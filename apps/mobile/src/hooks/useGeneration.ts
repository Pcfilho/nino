import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import {
  ANON_SESSION_HEADER,
  GENERATION_RETRY_AFTER_HEADER,
  asGenerationJobErrorCode,
  classifyGenerationTooManyRequests,
} from '@nino/shared';
import type {
  Consent,
  GenerationJobView as BaseGenerationJobView,
  GenerationStyle,
  PetExpression,
} from '@nino/shared';

import { ApiRequestError } from '@/lib/api';
import { getAnonSessionId } from '@/lib/anonSession';
import {
  AppCheckAttestationError,
  getAppCheckToken,
  isAppCheckAttestationError,
} from '@/lib/appCheck';
import type { GenerationFailure, GenerationFailureStage } from '@/lib/generationErrors';
import { queryKeys } from '@/lib/queryClient';
import { useAuth } from '@/auth/AuthProvider';

// Client do funil de geração → fala com o backend Nest (apps/api), não mais com Expo API routes.
// Enfileira (202 + jobId) e faz POLL até done/failed (eixo 6: poll, não SSE).
const ORIGIN = process.env.EXPO_PUBLIC_API_ORIGIN ?? 'http://localhost:8080';

// #293: corpo de erro da API tem `message` e, quando presente, `requestId` também no retorno
// HTTP de enqueue/poll (contrato #319). ApiRequestError (@/lib/api, já usado pelo Dr. Pet) é
// reaproveitado pelo shape (status + body), não pela função `apiRequest` — ela exige token
// sempre, e o enqueue de geração é anônimo-first (Bearer é opcional). No estágio `job`, o
// requestId vem da própria GenerationJobView devolvida pelo poll.
// #344: o header do 429 de burst é `Retry-After-generation` (sufixo do throttler nomeado, NÃO o
// `Retry-After` padrão — contrato §3.2). Ele só existe no `Response`, que `parseApiError`
// descartava; sem lê-lo aqui, o valor morre antes de virar telemetria. Não vira copy: a spec-06
// §10.4 proíbe prometer tempo de retorno.
class GenerationHttpError extends ApiRequestError {
  constructor(
    status: number,
    body: unknown,
    readonly retryAfterSeconds: number | null,
  ) {
    super(status, body);
  }
}

function readRetryAfterSeconds(res: Response): number | null {
  // `headers` é opcional na defensiva: Responses mockados em teste nem sempre a trazem.
  const raw = res.headers?.get?.(GENERATION_RETRY_AFTER_HEADER);
  if (!raw) return null;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

async function parseApiError(res: Response): Promise<ApiRequestError> {
  const body = (await res.json().catch(() => undefined)) as { message?: string; requestId?: string } | undefined;
  return new GenerationHttpError(res.status, body, readRetryAfterSeconds(res));
}

function apiErrorBody(err: ApiRequestError): { message?: string; requestId?: string } {
  return (err.body as { message?: string; requestId?: string } | undefined) ?? {};
}

type Status = 'idle' | 'queued' | 'processing' | 'done' | 'failed';
export type GenerationMode = 'single' | 'set';

// Shim do contrato empilhado: `portraits` do #114. `requestId` e `stage` já vêm do
// GenerationJobView compartilhado (#322/#326).
export interface SetPortrait {
  expression: PetExpression;
  url: string;
}
type GenerationJobView = BaseGenerationJobView & { portraits?: SetPortrait[] | null };

async function enqueueGeneration(
  photo: string,
  style: GenerationStyle,
  mode: GenerationMode,
  consent: Consent,
  getToken: () => Promise<string | null>,
  petId?: string | null,
): Promise<string> {
  const [token, appCheckToken] = await Promise.all([getToken(), getAppCheckToken()]);
  const anonSessionId = await getAnonSessionId();
  const res = await fetch(`${ORIGIN}/generation`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Firebase-AppCheck': appCheckToken,
      // #403: mesma anon_session_id que a linha abaixo já manda no BODY, agora também como
      // header — é o que dá ao servidor uma chave de correlação disponível ANTES de o corpo ser
      // parseado (log da requisição inteira, inclusive de um 4xx que nunca chega a ler o body).
      [ANON_SESSION_HEADER]: anonSessionId,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    // `petId` só viaja quando existe (#369): o funil aha-first gera ANTES de haver pet, e o
    // contrato o declara opcional justamente por isso. Mandá-lo é o que amarra a regeração ao
    // pet certo no servidor (`generation_jobs.pet_id`) — sem ele o cartoon novo nasce órfão.
    // A CLASSIFICAÇÃO do balde não depende deste campo: o servidor decide por histórico da
    // identidade (`classifyGenerationBucket`), e por isso não existe (nem deve existir) um
    // parâmetro de balde no corpo.
    body: JSON.stringify({ photo, style, anonSessionId, mode, consent, ...(petId ? { petId } : {}) }),
  });
  // Hoje estas rotas são @Public e o único guard que responde 401 é AppCheckGuard. Se Clerk
  // passar a protegê-las, este mapeamento deve distinguir o body/código antes de traduzir.
  if (res.status === 401) throw new AppCheckAttestationError();
  if (!res.ok) throw await parseApiError(res);
  const { jobId } = (await res.json()) as { jobId: string };
  return jobId;
}

async function fetchGenerationJob(jobId: string): Promise<GenerationJobView> {
  // #403: mesma id de sessão do enqueue — sem ela aqui, só a PRIMEIRA chamada do poll (que criou
  // o job) fica correlacionável; as demais, que é onde uma falha tardia do pipeline aparece, iam
  // ficar mudas no log do Cloud Run. getAnonSessionId() memoiza após a 1ª leitura do Keychain
  // (analytics.ts também depende disso), então chamá-la a cada poll não pesa.
  const anonSessionId = await getAnonSessionId().catch(() => null);
  const res = await fetch(`${ORIGIN}/generation/${jobId}`, {
    headers: anonSessionId ? { [ANON_SESSION_HEADER]: anonSessionId } : undefined,
  });
  if (!res.ok) throw await parseApiError(res);
  return (await res.json()) as GenerationJobView;
}

// Erro de rede (fetch rejeita antes de qualquer Response — sem conectividade, DNS, etc.) não
// vira ApiRequestError; `toGenerationFailure` trata esse `else` como status `null`, mesmo
// balde de "instabilidade" que 5xx.
// #344: campos que existem em toda falha e só variam nos dois caminhos de 429 / de job. Ficam
// explícitos (e não opcionais no tipo) pra que nenhum produtor novo de GenerationFailure esqueça
// de preenchê-los e a tela caia num degradado errado sem ninguém perceber.
const NO_FAILURE_DETAIL = {
  tooManyRequests: null,
  retryAfterSeconds: null,
  jobErrorCode: null,
  jobStage: null,
} as const satisfies Pick<
  GenerationFailure,
  'tooManyRequests' | 'retryAfterSeconds' | 'jobErrorCode' | 'jobStage'
>;

function toGenerationFailure(err: unknown, stage: GenerationFailureStage): GenerationFailure {
  if (isAppCheckAttestationError(err)) {
    return {
      ...NO_FAILURE_DETAIL,
      stage,
      status: 401,
      requestId: null,
      message: err instanceof Error ? err.message : String(err),
    };
  }
  if (err instanceof ApiRequestError) {
    const body = apiErrorBody(err);
    return {
      ...NO_FAILURE_DETAIL,
      stage,
      status: err.status,
      requestId: body.requestId ?? null,
      message: body.message ?? err.message,
      // Discrimina pela PRESENÇA de `code` (contrato §3.3); formato desconhecido devolve `null` e
      // a tela cai no degradado genérico em vez de adivinhar um balde.
      tooManyRequests: err.status === 429 ? classifyGenerationTooManyRequests(err.body) : null,
      retryAfterSeconds: err instanceof GenerationHttpError ? err.retryAfterSeconds : null,
    };
  }
  return {
    ...NO_FAILURE_DETAIL,
    stage,
    status: null,
    requestId: null,
    message: err instanceof Error ? err.message : String(err),
  };
}

export function useGeneration() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: ({
      photo,
      style,
      mode,
      consent,
      petId,
    }: {
      photo: string;
      style: GenerationStyle;
      mode: GenerationMode;
      consent: Consent;
      petId?: string | null;
    }) => enqueueGeneration(photo, style, mode, consent, getToken, petId),
    onSuccess: (id) => {
      setJobId(id);
    },
  });

  const jobQuery = useQuery({
    queryKey: queryKeys.generation.job(jobId ?? ''),
    queryFn: () => fetchGenerationJob(jobId as string),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.status === 'done' || data?.status === 'failed') return false;
      return 1500;
    },
  });

  const generate = useCallback(
    async (
      photo: string,
      style: GenerationStyle = 'pixar',
      mode: GenerationMode = 'single',
      consent: Consent,
      petId?: string | null,
    ) => {
      setJobId(null);
      if (jobId) {
        queryClient.removeQueries({ queryKey: queryKeys.generation.job(jobId) });
      }
      try {
        await mutation.mutateAsync({ photo, style, mode, consent, petId });
      } catch {
        // Falha silenciosa: erro fica exposto via `status`/`error`, sem rejeitar a promise
        // (capture.tsx chama `generate` com `void`, sem `.catch`).
      }
    },
    [jobId, mutation, queryClient],
  );

  // "Refazer foto" (spec-01 §2/§4): volta pro estado idle sem re-enfileirar — mesma limpeza
  // de query que `generate()` já faz no início, só que sem disparar uma mutation nova.
  const reset = useCallback(() => {
    if (jobId) {
      queryClient.removeQueries({ queryKey: queryKeys.generation.job(jobId) });
    }
    setJobId(null);
    mutation.reset();
  }, [jobId, mutation, queryClient]);

  // #339: reata o poll num job que JÁ foi enfileirado (outra sessão do app, antes de o tutor
  // sair no meio da geração) sem gastar uma nova geração paga. Não existe rota que ligue um job
  // anônimo ao `anonSessionId` depois do enqueue (contrato §7.3): a chave é o `jobId`, guardado
  // no device por @/lib/pendingGeneration. O poll é @Public, sem App Check nem throttle (§1.1).
  const resume = useCallback(
    (id: string) => {
      if (!id) return;
      setJobId((current) => (current === id ? current : id));
    },
    [],
  );

  const retry = useCallback(async () => {
    const variables = mutation.variables;
    if (!variables) {
      reset();
      return;
    }
    if (jobId) {
      queryClient.removeQueries({ queryKey: queryKeys.generation.job(jobId) });
    }
    setJobId(null);
    mutation.reset();
    try {
      await mutation.mutateAsync(variables);
    } catch {
      // Mesmo contrato de generate(): a falha seguinte volta pelo estado estruturado.
    }
  }, [jobId, mutation, queryClient, reset]);

  const job = jobQuery.data;
  const status: Status = jobId
    ? (job?.status ?? (jobQuery.isError ? 'failed' : 'queued'))
    : mutation.isPending
      ? 'queued'
      : mutation.isError
        ? 'failed'
        : 'idle';

  const portraitUrl = job?.status === 'done' ? job.portraitUrl : null;
  const portraits = job?.status === 'done' ? (job.portraits ?? null) : null;

  // #568: a mesma foto que foi (ou está sendo) mandada pro pipeline — é o que a espera usa pra
  // mostrar "é a SUA foto" em vez de um quadrado abstrato. `mutation.variables` é a fonte, não um
  // state próprio: sobrevive ao retry() (mesmas variables reenviadas) e some depois do reset()
  // (mutation.reset()), que é exatamente quando a espera deixa de renderizar. Um job RETOMADO
  // (#339, app reaberto no meio da geração) nunca passou por esta mutation nesta sessão — aqui a
  // foto é `null` de propósito, e é o gatilho real do fallback da GenerationSkeleton.
  const photo = mutation.variables?.photo ?? null;

  // #341: a identidade que a vision extraiu da foto. O campo já existia na API e no tipo
  // compartilhado desde a #333, mas nenhum código de mobile o lia — o cano chegava no fio e
  // parava (contrato §7, item 5). É por aqui que a espécie chega no funil sem ser perguntada.
  //
  // A guarda `status === 'done'` NÃO é redundante com a da API (contrato §2, regra 1): um poll
  // antigo em cache pode devolver identidade junto de um status que já mudou, e `identity` é
  // tudo-ou-nada por contrato — ou vem inteira e confiável (species + confidence garantidos,
  // confiança >= 0.55), ou vem `null`. Repetir a guarda aqui mantém a promessa do lado do
  // consumidor mesmo que o produtor mude. Os demais campos (`breedGuess`, `baseColor`,
  // `coatLength`, `earType`, `faceShape`) podem vir `null` INDIVIDUALMENTE com a identidade
  // presente: quem consome trata campo a campo, nunca assume o conjunto cheio.
  const identity = job?.status === 'done' ? (job.identity ?? null) : null;

  // #293: os 3 estágios que antes colapsavam no mesmo `Error.message` genérico. `job` (o
  // pipeline rodou e falhou de verdade) tem prioridade sobre `poll` (a última tentativa de GET
  // falhou) porque um job `failed` já é resposta completa — não é falha de transporte.
  const error: GenerationFailure | null = jobId
    ? job?.status === 'failed'
      ? {
          ...NO_FAILURE_DETAIL,
          stage: 'job',
          status: null,
          requestId: job.requestId ?? null,
          message: job.error ?? 'falhou',
          // `error` segue `string` no wire de propósito (contrato §4): estreitamos pro conjunto
          // conhecido e um código futuro vira `null` (degradado genérico) em vez de quebrar.
          jobErrorCode: asGenerationJobErrorCode(job.error),
          jobStage: job.stage ?? null,
        }
      : jobQuery.error
        ? toGenerationFailure(jobQuery.error, 'poll')
        : null
    : mutation.error
      ? toGenerationFailure(mutation.error, 'enqueue')
      : null;

  // `stage` do job (reading/generating/cutting) sai do hook pra alimentar a copy honesta da
  // espera (#345) — a API o OMITE quando não há estágio, então `undefined` vira `null` aqui.
  const stage = job?.stage ?? null;

  return {
    status,
    stage,
    portraitUrl,
    portraits,
    photo,
    identity,
    error,
    generate,
    jobId,
    reset,
    retry,
    resume,
  };
}
