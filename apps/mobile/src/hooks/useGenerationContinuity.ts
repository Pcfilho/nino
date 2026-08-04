import { useCallback, useEffect, useRef, useState } from 'react';

import type { GenerationFailure } from '@/lib/generationErrors';
import { getCartoon, saveCartoon, type LocalCartoon } from '@/lib/localCartoon';
import {
  clearPendingGeneration,
  getPendingGeneration,
  markGenerationPending,
} from '@/lib/pendingGeneration';

/**
 * Continuidade do funil (#339): o cartoon não some e o job não se perde.
 *
 * Duas peças, ambas caladas (spec-06 §9.3/§9.4):
 *
 * 1. **Salvar ao receber.** Assim que a geração conclui, os BYTES vão pro device antes de
 *    qualquer decisão de conta. O `portraitUrl` do poll é signed URL com TTL de 1h (contrato
 *    §1.2) — guardar a URL não é guardar o cartoon.
 * 2. **Retomar ao reabrir.** Se o tutor sai durante os 20-40s, o `jobId` guardado no device faz
 *    o poll recomeçar sozinho na próxima abertura e o reveal acontece.
 *
 * **Nada disso é anunciado e nada pede permissão de notificação.** Anunciar a rede é convidar a
 * plateia a cair nela, e o push é o tiro único reservado ao 1º lembrete de saúde (ADR 0002).
 * Consequência direta dessa lei: um job RETOMADO que falha nunca vira tela de erro. O tutor não
 * pediu nada nesta sessão; se a rede não pegou, ele só encontra a captura normal.
 *
 * RESOLVIDO na #347 (era TODO da #339): o gancho CONTINUA sendo de ROTA, e de propósito. Içá-lo
 * acima da árvore exigiria um provider global de geração só para carregar o `resume`/`reset` de
 * `useGeneration` que ele consome, e abriria a porta para dois polls no mesmo job. Em vez disso
 * o PORTÃO passou a levar o anônimo até a rota que já é dona dele: `useAnonReturn` manda quem
 * tem job em voo direto para `/capture` na abertura do app. Efeito idêntico ao de montar
 * app-wide, sem estado global novo, e igualmente calado.
 * TODO(#339): `mode: 'set'` (grid de 5 expressões) não é salvo: ele entrega `portraits`, não
 * `portraitUrl`. Hoje o set só existe atrás de `__DEV__` no funil.
 */

type GenerationStatus = 'idle' | 'queued' | 'processing' | 'done' | 'failed';

interface UseGenerationContinuityArgs {
  status: GenerationStatus;
  jobId: string | null;
  portraitUrl: string | null;
  error: GenerationFailure | null;
  /** `useGeneration().resume` — reata o poll num jobId já existente, sem re-enfileirar. */
  resume: (jobId: string) => void;
  /** `useGeneration().reset` — volta ao idle. */
  reset: () => void;
}

interface UseGenerationContinuityResult {
  /** Retrato efetivo: a URL do poll enquanto ela existe, senão o arquivo local. */
  portraitUrl: string | null;
  /** jobId efetivo: o do poll, ou o do cartoon restaurado do disco. */
  jobId: string | null;
  /** Registro local do cartoon em tela, quando ele já foi para o disco. */
  localCartoon: LocalCartoon | null;
  /** `true` até a leitura do marcador assentar. Segura o gate de consent por um tick. */
  restoring: boolean;
  /** `reset` do funil, estendido: também dispensa o cartoon restaurado do disco. */
  reset: () => void;
}

/**
 * Uma falha é TERMINAL quando insistir não muda nada: o pipeline rodou e falhou (`stage: 'job'`),
 * o enqueue foi recusado, ou o poll levou 4xx (job inexistente, requisição inválida).
 *
 * Instabilidade de rede e 5xx **não** são terminais, e a diferença é material: `useGeneration`
 * sintetiza `status: 'failed'` a partir de `jobQuery.isError`, o que acontece depois de apenas
 * 3 polls falhos (`retry: 2` em `queryClient.ts`). Tratar isso como fim de job apagaria o
 * marcador por causa de 5 segundos sem sinal — justamente o caso que a rede existe para cobrir.
 */
function isTerminalFailure(stage: string | null, status: number | null): boolean {
  if (stage === null) return true;
  if (stage === 'job' || stage === 'enqueue') return true;
  return status !== null && status >= 400 && status < 500;
}

export function useGenerationContinuity({
  status,
  jobId,
  portraitUrl,
  error,
  resume,
  reset,
}: UseGenerationContinuityArgs): UseGenerationContinuityResult {
  // `restored` viaja no ESTADO, não num ref: só o cartoon vindo do disco pode aparecer sem um
  // jobId ativo, e essa distinção é lida durante o render.
  const [localCartoon, setLocalCartoon] = useState<{
    record: LocalCartoon;
    restored: boolean;
  } | null>(null);
  const [restoring, setRestoring] = useState(true);
  const restoredRef = useRef(false);
  const savedJobRef = useRef<string | null>(null);
  const savingJobRef = useRef<string | null>(null);
  const handledFailureRef = useRef<string | null>(null);
  // Job que entrou em poll por RETOMADA (não por enqueue nesta sessão): nele, falha é calada.
  const resumedJobRef = useRef<string | null>(null);
  // jobId vivo, legível de dentro de um `await` sem closure velha.
  const liveJobIdRef = useRef<string | null>(jobId);

  useEffect(() => {
    liveJobIdRef.current = jobId;
  }, [jobId]);

  // 1. Abertura do app: se há job em voo guardado, reata o poll. Sem copy, sem prompt.
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    let cancelled = false;

    void (async () => {
      try {
        const pending = await getPendingGeneration();
        if (!pending || cancelled) return;

        // O job pode ter concluído e sido salvo antes do app morrer: nesse caso o cartoon já
        // está no disco e não há nada para retomar.
        const stored = await getCartoon(pending.jobId);
        if (cancelled) return;
        if (stored) {
          savedJobRef.current = stored.jobId;
          setLocalCartoon({ record: stored, restored: true });
          await clearPendingGeneration();
          return;
        }

        // A leitura é assíncrona: se o tutor já enfileirou uma geração NOVA (paga) nesse
        // intervalo, retomar por cima abandonaria o job que ele acabou de pagar.
        if (liveJobIdRef.current) return;

        resumedJobRef.current = pending.jobId;
        resume(pending.jobId);
      } finally {
        if (!cancelled) setRestoring(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [resume]);

  // 2. Job em voo: marca no device. Idempotente, então re-render e retomada não reescrevem.
  useEffect(() => {
    if (!jobId) return;
    if (status !== 'queued' && status !== 'processing') return;
    void markGenerationPending(jobId);
  }, [jobId, status]);

  // 3. Concluiu: salva os bytes ANTES de qualquer pergunta de conta.
  useEffect(() => {
    if (status !== 'done' || !jobId || !portraitUrl) return;
    if (savedJobRef.current === jobId || savingJobRef.current === jobId) return;
    savingJobRef.current = jobId;
    let cancelled = false;

    void (async () => {
      const record = await saveCartoon(jobId, portraitUrl);
      savingJobRef.current = null;
      // Download falho (rede, disco, URL já expirada): o marcador FICA. A próxima abertura
      // refaz o poll — que devolve uma signed URL nova — e tenta salvar de novo. Perder os
      // bytes em silêncio seria perder exatamente o presente que esta issue existe para guardar.
      if (!record) return;
      savedJobRef.current = jobId;
      await clearPendingGeneration();
      if (cancelled) return;
      setLocalCartoon({ record, restored: false });
    })();

    return () => {
      cancelled = true;
    };
  }, [jobId, portraitUrl, status]);

  // 4. Terminou mal. Duas decisões independentes: o que fazer com o marcador (só desfecho
  // terminal o apaga) e o que mostrar (job retomado nunca vira tela de erro).
  const failureStage = error?.stage ?? null;
  const failureStatus = error?.status ?? null;
  useEffect(() => {
    if (status !== 'failed') return;
    const key = `${jobId ?? 'sem-job'}:${failureStage}:${failureStatus}`;
    if (handledFailureRef.current === key) return;
    handledFailureRef.current = key;

    if (isTerminalFailure(failureStage, failureStatus)) void clearPendingGeneration();

    if (resumedJobRef.current && resumedJobRef.current === jobId) {
      resumedJobRef.current = null;
      reset();
    }
  }, [failureStage, failureStatus, jobId, reset, status]);

  // `reset` do funil estendido: dispensa também o cartoon restaurado do disco. Sem isso o
  // "Refazer foto" depois de um reveal restaurado não teria efeito nenhum.
  const resetWithLocal = useCallback(() => {
    resumedJobRef.current = null;
    setLocalCartoon(null);
    reset();
  }, [reset]);

  // Trocou de job (nova foto, retry): o cartoon do job anterior sai da TELA, mas continua no
  // disco — o arquivo é do tutor, não um cache do reveal corrente. Derivado, não efeito: o
  // vínculo com o job corrente é uma função do estado, não um estado a mais.
  const current =
    localCartoon && (localCartoon.record.jobId === jobId || (jobId === null && localCartoon.restored))
      ? localCartoon.record
      : null;

  // A URL do poll VENCE enquanto ela existe; o arquivo local é o fallback. Esta ordem é
  // CARREGADORA, e o motivo é concreto: a trava anti-retrigger da festa (pop-in, confete,
  // `portrait_revealed`) está ancorada no `portraitUrl`, não no `jobId`
  // (`SingleReveal.tsx`, `trackedRevealRef`). Invertida, a fonte trocaria da signed URL pro
  // arquivo local no meio do reveal, a `source` da Image remontaria e a festa contaria duas
  // vezes — e `portrait_revealed` é denominador de taxa de share e de conversão de signup
  // pós-reveal (`docs/product/metrics-northstar.md`, "Derivações do funil"). Nesta ordem o
  // arquivo local só entra quando é a ÚNICA fonte. `retomadaCalada.test.tsx` cerca isso: é
  // cerca viva, não memorial de bug entregue.
  // O reveal é idêntico nos dois caminhos: expo-image serve `file://` igual a `https://`.
  // TODO(#339): uma sessão parada mais de 1h no reveal ainda veria a signed URL expirar. Quem
  // fechar isso troca a fonte no `onError` da SingleReveal — é decisão de apresentação, não daqui.
  return {
    portraitUrl: portraitUrl ?? current?.uri ?? null,
    jobId: jobId ?? current?.jobId ?? null,
    localCartoon: current,
    restoring,
    reset: resetWithLocal,
  };
}
