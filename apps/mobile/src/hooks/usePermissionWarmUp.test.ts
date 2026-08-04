import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockHasSeen = jest.fn(async (..._args: unknown[]) => false);
const mockMarkSeen = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('@/lib/permissionWarmUp', () => ({
  hasSeenPermissionWarmUp: (...args: unknown[]) => mockHasSeen(...args),
  markSeenPermissionWarmUp: (...args: unknown[]) => mockMarkSeen(...args),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

import { usePermissionWarmUp } from './usePermissionWarmUp';

describe('usePermissionWarmUp', () => {
  beforeEach(() => {
    mockHasSeen.mockClear();
    mockMarkSeen.mockClear();
    mockTrack.mockClear();
    mockHasSeen.mockResolvedValue(false);
  });

  it('mostra o warm-up e dispara permission_warmup_shown quando ainda não foi visto', async () => {
    const { result } = await renderHook(() => usePermissionWarmUp('camera'));

    let shown = false;
    await act(async () => {
      shown = await result.current.maybeShow();
    });

    expect(shown).toBe(true);
    expect(result.current.visible).toBe(true);
    expect(mockTrack).toHaveBeenCalledWith('permission_warmup_shown', { kind: 'camera' });
  });

  it('não mostra o warm-up quando já foi visto nesta instalação', async () => {
    mockHasSeen.mockResolvedValue(true);
    const { result } = await renderHook(() => usePermissionWarmUp('notifications'));

    let shown = true;
    await act(async () => {
      shown = await result.current.maybeShow();
    });

    expect(shown).toBe(false);
    expect(result.current.visible).toBe(false);
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it('accept() esconde o sheet, marca como visto e dispara permission_warmup_accepted', async () => {
    const { result } = await renderHook(() => usePermissionWarmUp('photoLibrary'));
    await act(async () => {
      await result.current.maybeShow();
    });

    await act(async () => {
      result.current.accept();
    });

    expect(result.current.visible).toBe(false);
    await waitFor(() => expect(mockMarkSeen).toHaveBeenCalledWith('photoLibrary'));
    expect(mockTrack).toHaveBeenCalledWith('permission_warmup_accepted', { kind: 'photoLibrary' });
  });

  it('postpone() esconde o sheet, marca como visto e dispara permission_warmup_postponed', async () => {
    const { result } = await renderHook(() => usePermissionWarmUp('camera'));
    await act(async () => {
      await result.current.maybeShow();
    });

    await act(async () => {
      result.current.postpone();
    });

    expect(result.current.visible).toBe(false);
    await waitFor(() => expect(mockMarkSeen).toHaveBeenCalledWith('camera'));
    expect(mockTrack).toHaveBeenCalledWith('permission_warmup_postponed', { kind: 'camera' });
  });
});
