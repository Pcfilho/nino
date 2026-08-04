import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { useNotifications } from '@/hooks/useNotifications';
import { usePermissionWarmUp } from '@/hooks/usePermissionWarmUp';
import {
  disableDailyDigestReminder,
  enableDailyDigestReminder,
  isDailyDigestReminderEnabled,
} from '@/lib/digest/reminders';
import { petVoiceKey } from '@/lib/petVoice';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

export interface DailyDigestReminder {
  enabled: boolean;
  busy: boolean;
  toggle: (enabled: boolean) => Promise<void>;
}

/**
 * O lembrete único diário (um ping às 8h em vez de um por cuidado) e o desvio pelo warm-up de
 * permissão. Saiu da tela porque é a única parte do "Hoje" que não desenha nada: são três
 * efeitos, dois estados e um retorno de sheet.
 */
export function useDailyDigestReminder(petId: string): DailyDigestReminder {
  const { t } = useTranslation();
  const { user } = useAuth();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  const notifications = useNotifications();
  const warmUp = usePermissionWarmUp('notifications');
  const permissionAction = useSheetReturnStore((state) => state.permissionAction);
  const consumePermissionAction = useSheetReturnStore((state) => state.consumePermissionAction);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) void isDailyDigestReminderEnabled(user.id).then(setEnabled);
  }, [user]);

  const enable = useCallback(async () => {
    if (!user || !(await notifications.requestPermissions())) return;
    setBusy(true);
    try {
      await enableDailyDigestReminder({
        userId: user.id,
        petId,
        title: t(petVoiceKey('dailyDigest.notificationTitle', petVoiceEnabled)),
        body: t(petVoiceKey('dailyDigest.notificationBody', petVoiceEnabled)),
      });
      setEnabled(true);
    } finally {
      setBusy(false);
    }
  }, [notifications, petId, petVoiceEnabled, t, user]);

  const toggle = useCallback(
    async (next: boolean) => {
      if (!user || busy) return;
      if (!next) {
        setBusy(true);
        try {
          await disableDailyDigestReminder(user.id);
          setEnabled(false);
        } finally {
          setBusy(false);
        }
        return;
      }
      if (await warmUp.maybeShow()) {
        router.push({
          pathname: '/permission-warmup',
          params: { kind: 'notifications', source: 'daily-digest' },
        });
        return;
      }
      await enable();
    },
    [busy, enable, user, warmUp]
  );

  useEffect(() => {
    if (permissionAction?.kind !== 'notifications' || permissionAction.source !== 'daily-digest')
      return;
    consumePermissionAction();
    queueMicrotask(() => void enable());
  }, [consumePermissionAction, enable, permissionAction]);

  return { enabled, busy, toggle };
}
