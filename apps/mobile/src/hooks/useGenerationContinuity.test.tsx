import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { GenerationFailure } from '@/lib/generationErrors';

// `pendingGeneration` roda de VERDADE (AsyncStorage tem mock oficial em jest.setup.js) — o ciclo
// de vida do marcador é o núcleo da retomada, mockar isso esvaziaria o teste. Só o download de
// bytes é mockado: `localCartoon.test.ts` já cobre o filesystem.
const mockSaveCartoon = jest.fn();
const mockGetCartoon = jest.fn();
jest.mock('@/lib/localCartoon', () => ({
  saveCartoon: (...args: unknown[]) => mockSaveCartoon(...args),
  getCartoon: (...args: unknown[]) => mockGetCartoon(...args),
}));

// CERCA (spec-06 §9.3/§11.2, ADR 0002): a rede de segurança é CALADA. Se este fluxo um dia
// pedir permissão de push, estes mocks registram a chamada e o teste no fim do arquivo cai.
const mockRequestPermissions = jest.fn(async () => true);
const mockHasNotificationPermission = jest.fn(async () => false);
jest.mock('@/lib/notifications', () => ({
  requestPermissions: (...args: unknown[]) => mockRequestPermissions(...(args as [])),
  hasNotificationPermission: (...args: unknown[]) => mockHasNotificationPermission(...(args as [])),
  scheduleLocal: jest.fn(),
  scheduleLocalReminder: jest.fn(),
}));
const mockRequestPermissionsAsync = jest.fn(async () => ({ granted: true }));
jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: (...args: unknown[]) => mockRequestPermissionsAsync(...(args as [])),
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  setNotificationHandler: jest.fn(),
}));

import { getPendingGeneration, markGenerationPending } from '@/lib/pendingGeneration';

import { useGenerationContinuity } from './useGenerationContinuity';

type Status = 'idle' | 'queued' | 'processing' | 'done' | 'failed';

interface Props {
  status: Status;
  jobId: string | null;
  portraitUrl: string | null;
  error: GenerationFailure | null;
}

const mockResume = jest.fn();
const mockReset = jest.fn();

function render(initial: Props) {
  return renderHook(
    (props: Props) =>
      useGenerationContinuity({ ...props, resume: mockResume, reset: mockReset }),
    { initialProps: initial },
  );
}

const idle: Props = { status: 'idle', jobId: null, portraitUrl: null, error: null };

// #344 tornou os quatro campos de detalhe obrigatórios em GenerationFailure.
const NO_DETAIL = {
  tooManyRequests: null,
  retryAfterSeconds: null,
  jobErrorCode: null,
  jobStage: null,
} as const;

function pollFailure(status: number | null): GenerationFailure {
  return { ...NO_DETAIL, stage: 'poll', status, requestId: null, message: 'boom' };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mockGetCartoon.mockResolvedValue(null);
  mockSaveCartoon.mockImplementation(async (jobId: string) => ({
    jobId,
    uri: `file:///document/cartoons/${jobId}.png`,
    createdAt: '2026-07-25T12:00:00.000Z',
  }));
});

describe('salvar ao receber', () => {
  it('escreve os bytes assim que o job conclui, sem depender de conta nem de gesto', async () => {
    const { rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });

    await rerender({
      status: 'done',
      jobId: 'job-1',
      portraitUrl: 'https://storage/portrait.png?sig=abc',
      error: null,
    });

    await waitFor(() =>
      expect(mockSaveCartoon).toHaveBeenCalledWith('job-1', 'https://storage/portrait.png?sig=abc'),
    );
  });

  // Ordem deliberada: a fonte NÃO troca no meio do reveal. Trocar remontaria a `source` da Image
  // e a trava anti-retrigger da festa está ancorada no `portraitUrl`, não no `jobId`
  // (`SingleReveal.tsx`), então `portrait_revealed` contaria duas vezes. O arquivo local é
  // fallback, não substituto.
  it('não troca a fonte da imagem no meio do reveal, mesmo já tendo o arquivo local', async () => {
    const { result, rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });

    await rerender({ status: 'done', jobId: 'job-1', portraitUrl: 'https://storage/a.png', error: null });

    await waitFor(() => expect(mockSaveCartoon).toHaveBeenCalled());
    expect(result.current.portraitUrl).toBe('https://storage/a.png');
    expect(result.current.localCartoon?.uri).toBe('file:///document/cartoons/job-1.png');
    expect(result.current.jobId).toBe('job-1');
  });

  it('mantém a URL remota quando o download falha: o reveal nunca fica sem imagem', async () => {
    mockSaveCartoon.mockResolvedValue(null);
    const { result, rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });

    await rerender({ status: 'done', jobId: 'job-1', portraitUrl: 'https://storage/a.png', error: null });

    await waitFor(() => expect(mockSaveCartoon).toHaveBeenCalled());
    expect(result.current.portraitUrl).toBe('https://storage/a.png');
  });

  it('salva uma única vez por job, mesmo com vários re-renders em done', async () => {
    const done: Props = {
      status: 'done',
      jobId: 'job-1',
      portraitUrl: 'https://storage/a.png',
      error: null,
    };
    const { rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });

    await rerender(done);
    await waitFor(() => expect(mockSaveCartoon).toHaveBeenCalledTimes(1));
    await rerender({ ...done });
    await rerender({ ...done });

    expect(mockSaveCartoon).toHaveBeenCalledTimes(1);
  });
});

describe('marcador do job em voo', () => {
  it('marca o job enquanto ele está em voo', async () => {
    await render({ ...idle, status: 'queued', jobId: 'job-1' });

    await waitFor(async () =>
      expect(await getPendingGeneration()).toMatchObject({ jobId: 'job-1' }),
    );
  });

  it('limpa o marcador quando o job conclui', async () => {
    const { rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });
    await waitFor(async () => expect(await getPendingGeneration()).not.toBeNull());

    await rerender({ status: 'done', jobId: 'job-1', portraitUrl: 'https://storage/a.png', error: null });

    await waitFor(async () => expect(await getPendingGeneration()).toBeNull());
  });

  it('limpa o marcador quando o job falha', async () => {
    const { rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });
    await waitFor(async () => expect(await getPendingGeneration()).not.toBeNull());

    await rerender({
      status: 'failed',
      jobId: 'job-1',
      portraitUrl: null,
      error: {
        ...NO_DETAIL,
        stage: 'job',
        status: null,
        requestId: 'req-1',
        message: 'generation_failed',
      },
    });

    await waitFor(async () => expect(await getPendingGeneration()).toBeNull());
  });

  // O presente só está guardado quando os BYTES estão no disco. Se o download falhou, apagar o
  // marcador jogaria fora a única chance de recuperar o cartoon (a signed URL expira em 1h).
  it('MANTÉM o marcador quando o download falha, pra próxima abertura tentar de novo', async () => {
    mockSaveCartoon.mockResolvedValue(null);
    const { rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });
    await waitFor(async () => expect(await getPendingGeneration()).not.toBeNull());

    await rerender({ status: 'done', jobId: 'job-1', portraitUrl: 'https://storage/a.png', error: null });

    await waitFor(() => expect(mockSaveCartoon).toHaveBeenCalled());
    expect(await getPendingGeneration()).toMatchObject({ jobId: 'job-1' });
  });

  // `useGeneration` sintetiza `failed` a partir de `jobQuery.isError`, o que acontece depois de
  // apenas 3 polls falhos (retry: 2). Uma queda de sinal de segundos NÃO é fim de job.
  it('MANTÉM o marcador numa falha de rede: instabilidade não é desfecho', async () => {
    const { rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });
    await waitFor(async () => expect(await getPendingGeneration()).not.toBeNull());

    await rerender({ status: 'failed', jobId: 'job-1', portraitUrl: null, error: pollFailure(null) });

    expect(await getPendingGeneration()).toMatchObject({ jobId: 'job-1' });
  });

  it('MANTÉM o marcador num 5xx: o servidor tossiu, o job pode estar vivo', async () => {
    const { rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });
    await waitFor(async () => expect(await getPendingGeneration()).not.toBeNull());

    await rerender({ status: 'failed', jobId: 'job-1', portraitUrl: null, error: pollFailure(503) });

    expect(await getPendingGeneration()).toMatchObject({ jobId: 'job-1' });
  });
});

describe('retomada ao reabrir', () => {
  it('reata o poll do job guardado, sem re-enfileirar geração', async () => {
    await markGenerationPending('job-em-voo');

    await render(idle);

    await waitFor(() => expect(mockResume).toHaveBeenCalledWith('job-em-voo'));
    expect(mockReset).not.toHaveBeenCalled();
  });

  it('não retoma nada quando não há job guardado', async () => {
    await render(idle);

    await waitFor(() => expect(mockGetCartoon).not.toHaveBeenCalled());
    expect(mockResume).not.toHaveBeenCalled();
  });

  // A leitura do marcador é assíncrona (AsyncStorage + índice em disco). Se o tutor enfileirar
  // uma geração NOVA nesse intervalo, retomar por cima abandona o job que ele acabou de PAGAR:
  // `resume()` reata o poll noutro jobId e a geração paga fica órfã, sem tela e sem reembolso.
  it('não retoma por cima de uma geração nova enfileirada durante a leitura do marcador', async () => {
    await markGenerationPending('job-em-voo');
    let releaseLookup: () => void = () => undefined;
    mockGetCartoon.mockImplementation(
      () =>
        new Promise((resolve) => {
          releaseLookup = () => resolve(null);
        }),
    );

    const { rerender } = await render(idle);
    await waitFor(() => expect(mockGetCartoon).toHaveBeenCalledWith('job-em-voo'));

    // Enfileirou (e pagou) enquanto a leitura não voltou.
    await rerender({ status: 'queued', jobId: 'job-pago', portraitUrl: null, error: null });
    await act(async () => {
      releaseLookup();
    });

    expect(mockResume).not.toHaveBeenCalled();
    // E o job pago é o que fica marcado no device, não o antigo.
    await waitFor(async () => expect(await getPendingGeneration()).toMatchObject({ jobId: 'job-pago' }));
  });

  it('job retomado que chega a done tem os bytes salvos e entrega o reveal', async () => {
    await markGenerationPending('job-em-voo');
    const { result, rerender } = await render(idle);
    await waitFor(() => expect(mockResume).toHaveBeenCalledWith('job-em-voo'));

    await rerender({ status: 'processing', jobId: 'job-em-voo', portraitUrl: null, error: null });
    await rerender({
      status: 'done',
      jobId: 'job-em-voo',
      portraitUrl: 'https://storage/a.png',
      error: null,
    });

    await waitFor(() => expect(result.current.portraitUrl).toBe('https://storage/a.png'));
    await waitFor(() =>
      expect(mockSaveCartoon).toHaveBeenCalledWith('job-em-voo', 'https://storage/a.png'),
    );
    await waitFor(async () => expect(await getPendingGeneration()).toBeNull());
  });

  // O caminho em que o arquivo local é a ÚNICA fonte: o job já saiu de cena e o reveal continua
  // funcionando idêntico, servido do disco.
  it('sem fonte do poll, o reveal é servido pelo arquivo local', async () => {
    const { result, rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });
    await rerender({ status: 'done', jobId: 'job-1', portraitUrl: 'https://storage/a.png', error: null });
    await waitFor(() => expect(mockSaveCartoon).toHaveBeenCalled());

    await rerender({ status: 'done', jobId: 'job-1', portraitUrl: null, error: null });

    expect(result.current.portraitUrl).toBe('file:///document/cartoons/job-1.png');
  });

  it('job que já concluiu antes do app morrer: mostra o disco e não reata o poll', async () => {
    await markGenerationPending('job-concluido');
    mockGetCartoon.mockResolvedValue({
      jobId: 'job-concluido',
      uri: 'file:///document/cartoons/job-concluido.png',
      createdAt: '2026-07-25T12:00:00.000Z',
    });

    const { result } = await render(idle);

    await waitFor(() =>
      expect(result.current.portraitUrl).toBe('file:///document/cartoons/job-concluido.png'),
    );
    expect(result.current.jobId).toBe('job-concluido');
    expect(mockResume).not.toHaveBeenCalled();
    await waitFor(async () => expect(await getPendingGeneration()).toBeNull());
  });

  it('job retomado que a API não conhece mais (404) limpa o registro e volta calado', async () => {
    await markGenerationPending('job-fantasma');
    const { rerender } = await render(idle);
    await waitFor(() => expect(mockResume).toHaveBeenCalledWith('job-fantasma'));

    await rerender({
      status: 'failed',
      jobId: 'job-fantasma',
      portraitUrl: null,
      error: pollFailure(404),
    });

    await waitFor(() => expect(mockReset).toHaveBeenCalled());
    await waitFor(async () => expect(await getPendingGeneration()).toBeNull());
  });

  it('404 não retoma em laço: a segunda abertura já não tem o que retomar', async () => {
    await markGenerationPending('job-fantasma');
    const first = await render(idle);
    await waitFor(() => expect(mockResume).toHaveBeenCalledWith('job-fantasma'));
    await first.rerender({
      status: 'failed',
      jobId: 'job-fantasma',
      portraitUrl: null,
      error: pollFailure(404),
    });
    await waitFor(async () => expect(await getPendingGeneration()).toBeNull());
    await first.unmount();
    mockResume.mockClear();

    await render(idle); // "reabrir o app"

    await waitFor(async () => expect(await getPendingGeneration()).toBeNull());
    expect(mockResume).not.toHaveBeenCalled();
  });

  it('404 num job recém-enfileirado NÃO é engolido: a tela de erro do funil segue valendo', async () => {
    const { rerender } = await render({ ...idle, status: 'queued', jobId: 'job-novo' });

    await rerender({ status: 'failed', jobId: 'job-novo', portraitUrl: null, error: pollFailure(404) });

    await waitFor(async () => expect(await getPendingGeneration()).toBeNull());
    expect(mockReset).not.toHaveBeenCalled();
  });

  // A rede é calada nos DOIS sentidos: se não pegou, ninguém fica sabendo. O tutor não pediu
  // nada nesta sessão — uma tela de erro sobre um job que ele nem lembra de ter deixado rodando
  // é a rede se anunciando (spec-06 §9.3).
  it('falha 5xx num job retomado também é calada, mas o marcador sobrevive', async () => {
    await markGenerationPending('job-em-voo');
    const { rerender } = await render(idle);
    await waitFor(() => expect(mockResume).toHaveBeenCalledWith('job-em-voo'));

    await rerender({ status: 'failed', jobId: 'job-em-voo', portraitUrl: null, error: pollFailure(503) });

    await waitFor(() => expect(mockReset).toHaveBeenCalled());
    expect(await getPendingGeneration()).toMatchObject({ jobId: 'job-em-voo' });
  });

  it('marcador vencido (mais de 24h) não ressuscita reveal nenhum', async () => {
    await AsyncStorage.setItem(
      'nino_pending_generation_v1',
      JSON.stringify({ jobId: 'job-antigo', startedAt: new Date(Date.now() - 48 * 3600_000).toISOString() }),
    );

    await render(idle);

    await waitFor(async () => expect(await getPendingGeneration()).toBeNull());
    expect(mockResume).not.toHaveBeenCalled();
  });

  // BLOQUEADOR pego na revisão adversarial: `reset()` zera o jobId, e o cartoon já salvo
  // continuava valendo como fonte — o reveal ficava preso na tela e a câmera era inalcançável
  // pelo resto da sessão.
  it('reset depois de um reveal restaurado libera a tela (não prende no cartoon salvo)', async () => {
    await markGenerationPending('job-concluido');
    mockGetCartoon.mockResolvedValue({
      jobId: 'job-concluido',
      uri: 'file:///document/cartoons/job-concluido.png',
      createdAt: '2026-07-25T12:00:00.000Z',
    });
    const { result } = await render(idle);
    await waitFor(() => expect(result.current.portraitUrl).not.toBeNull());

    await act(async () => {
      result.current.reset();
    });

    expect(result.current.portraitUrl).toBeNull();
    expect(result.current.localCartoon).toBeNull();
    expect(mockReset).toHaveBeenCalled();
  });

  // `generate()` e `retry()` zeram o jobId ANTES de enfileirar o próximo. Só o cartoon vindo do
  // disco pode aparecer sem jobId; o recém-salvo, não — senão o reveal anterior pisca por cima
  // da espera da geração nova.
  it('regerar (jobId nulo por um render) não faz o cartoon anterior reaparecer', async () => {
    const { result, rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });
    await rerender({ status: 'done', jobId: 'job-1', portraitUrl: 'https://storage/a.png', error: null });
    await waitFor(() => expect(result.current.localCartoon).not.toBeNull());

    await rerender({ status: 'queued', jobId: null, portraitUrl: null, error: null });

    expect(result.current.portraitUrl).toBeNull();
    expect(result.current.localCartoon).toBeNull();
  });

  it('reset depois de um reveal fresco também não deixa o arquivo local segurar a tela', async () => {
    const { result, rerender } = await render({ ...idle, status: 'queued', jobId: 'job-1' });
    await rerender({ status: 'done', jobId: 'job-1', portraitUrl: 'https://storage/a.png', error: null });
    await waitFor(() => expect(result.current.localCartoon).not.toBeNull());

    // `reset()` do useGeneration zera jobId e portraitUrl; a rota re-renderiza em idle.
    await act(async () => {
      result.current.reset();
    });
    await rerender(idle);

    expect(result.current.portraitUrl).toBeNull();
  });
});

it('CERCA: nenhum ponto do fluxo pede permissão de notificação', async () => {
  await markGenerationPending('job-em-voo');
  const { rerender } = await render(idle);
  await waitFor(() => expect(mockResume).toHaveBeenCalledWith('job-em-voo'));

  await rerender({ status: 'processing', jobId: 'job-em-voo', portraitUrl: null, error: null });
  await rerender({
    status: 'done',
    jobId: 'job-em-voo',
    portraitUrl: 'https://storage/a.png',
    error: null,
  });
  await waitFor(() => expect(mockSaveCartoon).toHaveBeenCalled());

  expect(mockRequestPermissions).not.toHaveBeenCalled();
  expect(mockHasNotificationPermission).not.toHaveBeenCalled();
  expect(mockRequestPermissionsAsync).not.toHaveBeenCalled();
});
