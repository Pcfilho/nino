import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { PermissionWarmUpSheet } from '@/components/ui';
import { usePermissionWarmUp } from '@/hooks/usePermissionWarmUp';
import type { PermissionWarmUpKind } from '@/lib/permissionWarmUp';
import { type PermissionWarmUpSource, useSheetReturnStore } from '@/stores/useSheetReturnStore';

const kinds: readonly PermissionWarmUpKind[] = ['camera', 'photoLibrary', 'notifications'];
const sources: readonly PermissionWarmUpSource[] = ['capture', 'medication-calendar', 'daily-digest'];

export default function PermissionWarmUpRoute() {
  const { t } = useTranslation();
  const { kind: rawKind, source: rawSource } = useLocalSearchParams<{ kind?: string; source?: string }>();
  const kind: PermissionWarmUpKind = kinds.includes(rawKind as PermissionWarmUpKind)
    ? (rawKind as PermissionWarmUpKind)
    : 'camera';
  const source = sources.includes(rawSource as PermissionWarmUpSource)
    ? (rawSource as PermissionWarmUpSource)
    : null;
  const { accept, postpone: markPostponed } = usePermissionWarmUp(kind);
  const completePermissionWarmUp = useSheetReturnStore((state) => state.completePermissionWarmUp);
  const handled = useRef(false);

  useEffect(
    () => () => {
      if (!handled.current) markPostponed();
    },
    [markPostponed]
  );

  function postpone() {
    handled.current = true;
    markPostponed();
    router.back();
  }

  function continueFlow() {
    handled.current = true;
    accept();
    if (source) completePermissionWarmUp({ kind, source });
    router.back();
  }

  // #574: `presentation`/detentes desta rota moraram aqui até esta correção — mesmo defeito do
  // #508 (a tela nasce card de tela cheia antes da opção chegar), só que a cerca não cobria
  // `src/app/` para pegá-lo. Agora vivem no <Stack.Screen> de `_layout.tsx`.
  return (
    <PermissionWarmUpSheet
      testID={`permission-warmup-${kind === 'photoLibrary' ? 'photo-library' : kind}`}
      title={t(`permissionWarmUp.${kind}.title`)}
      body={t(`permissionWarmUp.${kind}.body`)}
      continueLabel={t('common.continue')}
      postponeLabel={t('common.notNow')}
      onContinue={continueFlow}
      onPostpone={postpone}
    />
  );
}
