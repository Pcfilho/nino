import { useCallback, useState } from 'react';

import { trackWithSession } from '@/lib/analytics';
import {
  hasSeenPermissionWarmUp,
  markSeenPermissionWarmUp,
  type PermissionWarmUpKind,
} from '@/lib/permissionWarmUp';

export function usePermissionWarmUp(kind: PermissionWarmUpKind) {
  const [visible, setVisible] = useState(false);

  const maybeShow = useCallback(async (): Promise<boolean> => {
    if (await hasSeenPermissionWarmUp(kind)) return false;
    setVisible(true);
    trackWithSession('permission_warmup_shown', { kind });
    return true;
  }, [kind]);

  const accept = useCallback(() => {
    setVisible(false);
    void markSeenPermissionWarmUp(kind);
    trackWithSession('permission_warmup_accepted', { kind });
  }, [kind]);

  const postpone = useCallback(() => {
    setVisible(false);
    void markSeenPermissionWarmUp(kind);
    trackWithSession('permission_warmup_postponed', { kind });
  }, [kind]);

  return { visible, maybeShow, accept, postpone };
}
