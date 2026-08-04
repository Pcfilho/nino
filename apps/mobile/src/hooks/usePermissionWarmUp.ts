import { useCallback, useState } from 'react';

import { trackWithSession } from '@/lib/analytics';
import {
  hasSeenPermissionWarmUp,
  markSeenPermissionWarmUp,
  type PermissionWarmUpKind,
} from '@/lib/permissionWarmUp';

// Warm-up antes de toda permissão (#17, ADR 0002) — tela de contexto exibida antes do prompt
// nativo do SO, uma vez por instalação por tipo de permissão. Recusar/adiar não bloqueia o fluxo
// (só decide se o app segue pro prompt nativo agora ou não).
// Callbacks memoizados (useCallback, dep só em `kind`) pra ficarem referencialmente estáveis —
// call sites que os usam dentro de um useEffect não precisam driblar o exhaustive-deps.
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
