import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Banner } from '@/components/ui';
import type { DrPetErrorDetail } from '@/lib/drPetErrors';

export type DrPetSendError = DrPetErrorDetail | { code: 'generic' };

// global vs. kill switch pedem explicações diferentes). Este componente é o mapa código→copy; a
export function DrPetErrorBanner({ error }: { error: DrPetSendError }) {
  const { t } = useTranslation();

  const copy = (() => {
    switch (error.code) {
      case 'drpet_rate_limit_exceeded':
        return t('drPet.error.rateLimit', {
          seconds: Math.max(1, Math.ceil((error.retryAfterMs ?? 1000) / 1000)),
        });
      case 'drpet_daily_message_quota_exhausted':
        return t('drPet.error.dailyQuota');
      case 'drpet_daily_global_quota_exhausted':
        return t('drPet.error.globalQuota');
      case 'drpet_kill_switch_enabled':
        return t('drPet.error.killSwitch');
      default:
        return t('drPet.error.generic');
    }
  })();

  return (
    <View className="px-6 pb-3">
      <Banner tone="info" testID="dr-pet-error-banner" message={copy} />
    </View>
  );
}
