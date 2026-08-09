const mockGetPendingGeneration = jest.fn();
jest.mock('@/lib/pendingGeneration', () => ({
  getPendingGeneration: () => mockGetPendingGeneration(),
}));

const mockGetLatestCartoon = jest.fn();
jest.mock('@/lib/localCartoon', () => ({
  getLatestCartoon: () => mockGetLatestCartoon(),
}));

import { renderHook, waitFor } from '@testing-library/react-native';

import { useAnonReturn } from './useAnonReturn';

describe('useAnonReturn (#347)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPendingGeneration.mockResolvedValue(null);
    mockGetLatestCartoon.mockResolvedValue(null);
  });

  it('device limpo: welcome, como sempre foi', async () => {
    const { result } = await renderHook(() => useAnonReturn());
    await waitFor(() => expect(result.current.resolving).toBe(false));
    expect(result.current.destination).toBe('/onboarding');
  });

  it('cartoon salvo no device: casa anônima', async () => {
    mockGetLatestCartoon.mockResolvedValue({
      jobId: 'job-1',
      uri: 'file:///cartoons/job-1.png',
      createdAt: '2026-07-24T10:00:00.000Z',
    });
    const { result } = await renderHook(() => useAnonReturn());
    await waitFor(() => expect(result.current.resolving).toBe(false));
    expect(result.current.destination).toBe('/anon-home');
  });

  it('job em voo SEM cartoon salvo: captura (é a 1ª geração, não há casa pra onde voltar)', async () => {
    mockGetPendingGeneration.mockResolvedValue({
      jobId: 'job-2',
      startedAt: '2026-07-25T09:00:00.000Z',
    });
    const { result } = await renderHook(() => useAnonReturn());
    await waitFor(() => expect(result.current.resolving).toBe(false));
    expect(result.current.destination).toBe('/capture');
  });

  it('job em voo COM cartoon salvo: casa anônima, que é quem empilha a captura', async () => {
    mockGetPendingGeneration.mockResolvedValue({
      jobId: 'job-2',
      startedAt: '2026-07-25T09:00:00.000Z',
    });
    mockGetLatestCartoon.mockResolvedValue({
      jobId: 'job-1',
      uri: 'file:///cartoons/job-1.png',
      createdAt: '2026-07-24T10:00:00.000Z',
    });
    const { result } = await renderHook(() => useAnonReturn());
    await waitFor(() => expect(result.current.resolving).toBe(false));
    expect(result.current.destination).toBe('/anon-home');
  });

  it('desligado (usuário autenticado): não toca no device nem resolve', async () => {
    const { result } = await renderHook(() => useAnonReturn(false));
    expect(result.current.resolving).toBe(true);
    expect(mockGetLatestCartoon).not.toHaveBeenCalled();
    expect(mockGetPendingGeneration).not.toHaveBeenCalled();
  });

  it('storage indisponível degrada pro funil normal, nunca pra tela em branco', async () => {
    mockGetLatestCartoon.mockRejectedValue(new Error('storage off'));
    const { result } = await renderHook(() => useAnonReturn());
    await waitFor(() => expect(result.current.resolving).toBe(false));
    expect(result.current.destination).toBe('/onboarding');
  });

  it('enquanto o device não responde, segue resolvendo (o portão não redireciona)', async () => {
    mockGetLatestCartoon.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderHook(() => useAnonReturn());
    expect(result.current.resolving).toBe(true);
    expect(result.current.destination).toBe('/onboarding');
  });
});
