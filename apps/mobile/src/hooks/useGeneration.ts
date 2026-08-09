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

const ORIGIN = process.env.EXPO_PUBLIC_API_ORIGIN ?? 'http://localhost:8080';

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
      [ANON_SESSION_HEADER]: anonSessionId,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ photo, style, anonSessionId, mode, consent, ...(petId ? { petId } : {}) }),
  });
  if (res.status === 401) throw new AppCheckAttestationError();
  if (!res.ok) throw await parseApiError(res);
  const { jobId } = (await res.json()) as { jobId: string };
  return jobId;
}

async function fetchGenerationJob(jobId: string): Promise<GenerationJobView> {
  const anonSessionId = await getAnonSessionId().catch(() => null);
  const res = await fetch(`${ORIGIN}/generation/${jobId}`, {
    headers: anonSessionId ? { [ANON_SESSION_HEADER]: anonSessionId } : undefined,
  });
  if (!res.ok) throw await parseApiError(res);
  return (await res.json()) as GenerationJobView;
}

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
      }
    },
    [jobId, mutation, queryClient],
  );

  const reset = useCallback(() => {
    if (jobId) {
      queryClient.removeQueries({ queryKey: queryKeys.generation.job(jobId) });
    }
    setJobId(null);
    mutation.reset();
  }, [jobId, mutation, queryClient]);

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

  const photo = mutation.variables?.photo ?? null;

  const identity = job?.status === 'done' ? (job.identity ?? null) : null;

  const error: GenerationFailure | null = jobId
    ? job?.status === 'failed'
      ? {
          ...NO_FAILURE_DETAIL,
          stage: 'job',
          status: null,
          requestId: job.requestId ?? null,
          message: job.error ?? 'falhou',
          jobErrorCode: asGenerationJobErrorCode(job.error),
          jobStage: job.stage ?? null,
        }
      : jobQuery.error
        ? toGenerationFailure(jobQuery.error, 'poll')
        : null
    : mutation.error
      ? toGenerationFailure(mutation.error, 'enqueue')
      : null;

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
