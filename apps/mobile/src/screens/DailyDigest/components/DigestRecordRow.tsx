import type { DailyDigestItem } from '@nino/shared';
import { useTranslation } from 'react-i18next';

import { Card, ListItem, StatusChip } from '@/components/ui';
import { petVoiceKey } from '@/lib/petVoice';

export type RecordDigestItem = Extract<DailyDigestItem, { kind: 'immunization' | 'weight' }>;

function shortDate(date: string, language: string): string {
  const [, month, day] = date.split('-');
  return language.startsWith('pt') ? `${day}/${month}` : `${month}/${day}`;
}

export interface DigestRecordRowProps {
  item: RecordDigestItem;
  petVoiceEnabled: boolean;
  onPress: () => void;
}

export function DigestRecordRow({ item, petVoiceEnabled, onPress }: DigestRecordRowProps) {
  const { t, i18n } = useTranslation();

  if (item.kind === 'weight') {
    return (
      <Card className="p-0" testID={`daily-digest-item-${item.kind}`}>
        <ListItem
          testID={`daily-digest-open-${item.kind}`}
          icon="scalemass"
          title={t(petVoiceKey('dailyDigest.item.weight.title', petVoiceEnabled))}
          subtitle={t(petVoiceKey('dailyDigest.item.weight.body', petVoiceEnabled))}
          onPress={onPress}
        />
      </Card>
    );
  }

  return (
    <Card className="p-0" testID={`daily-digest-item-${item.kind}`}>
      <ListItem
        testID={`daily-digest-open-${item.kind}`}
        icon="syringe"
        title={item.name}
        subtitle={t('dailyDigest.item.immunization.due', {
          date: shortDate(item.nextDueAt, i18n.language),
        })}
        status={
          <StatusChip
            status={item.status}
            testID={`daily-digest-status-${item.immunizationId}`}
            label={t(`dailyDigest.item.immunization.chip.${item.status}`)}
          />
        }
        onPress={onPress}
      />
    </Card>
  );
}
