import { useTranslation } from 'react-i18next';

import { Card, Text } from '@/components/ui';

export interface DiscoveryCardProps {
  discovery: string;
  testID?: string;
}

export function DiscoveryCard({
  discovery,
  testID = 'daily-digest-discovery',
}: DiscoveryCardProps) {
  const { t } = useTranslation();

  return (
    <Card testID={testID} className="gap-2">
      <Text className="text-xs text-ink-soft">{t('dailyDigest.discovery.caption')}</Text>
      <Text className="text-sm" numberOfLines={3} testID={`${testID}-body`}>
        {discovery}
      </Text>
    </Card>
  );
}
