import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Card, ListItem, SectionHeader, StatusChip, Text } from '@/components/ui';

import { milestoneTrailFrom } from '../hooks/milestones';

export interface MilestoneTrailProps {
  careCount: number;
  nextMilestone: number | null;
  testID?: string;
}

export function MilestoneTrail({
  careCount,
  nextMilestone,
  testID = 'nino-milestone-trail',
}: MilestoneTrailProps) {
  const { t } = useTranslation();
  const steps = milestoneTrailFrom(careCount, nextMilestone);
  const remaining = nextMilestone === null ? 0 : Math.max(0, nextMilestone - careCount);

  return (
    <View className="gap-3" testID={testID}>
      <SectionHeader title={t('ninoEvolution.journeyTitle')} />
      <Text className="text-sm text-ink-soft" testID={`${testID}-count`}>
        {t('ninoEvolution.careCount', { count: careCount })}
      </Text>
      <Card className="p-0">
        {steps.map((step) => (
          <ListItem
            key={step.count}
            testID={`${testID}-${step.count}`}
            icon={step.reached ? 'checkmark.seal.fill' : 'circle'}
            title={t('ninoEvolution.milestoneLabel', { count: step.count })}
            status={
              step.reached ? (
                <StatusChip
                  status="up_to_date"
                  label={t('ninoEvolution.milestoneReached')}
                  testID={`${testID}-${step.count}-chip`}
                />
              ) : step.next ? (
                <StatusChip
                  status="not_registered"
                  label={t('ninoEvolution.milestoneNext')}
                  testID={`${testID}-${step.count}-chip`}
                />
              ) : undefined
            }
          />
        ))}
      </Card>
      <Text className="text-sm text-ink-soft" testID={`${testID}-remaining`}>
        {nextMilestone === null
          ? t('ninoEvolution.allMilestones')
          : t('ninoEvolution.nextMilestone', { count: remaining })}
      </Text>
    </View>
  );
}
