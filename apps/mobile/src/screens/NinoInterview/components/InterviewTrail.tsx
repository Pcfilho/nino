import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { cn } from '@/lib/cn';

export interface InterviewTrailProps {
  total: number;
  current: number;
  testID?: string;
}

function dotClasses(position: number, current: number): string {
  if (position === current) return 'w-[18px] bg-accent';
  if (position < current) return 'w-[6px] bg-accent';
  return 'w-[6px] bg-border';
}

export function InterviewTrail({
  total,
  current,
  testID = 'interview-trail',
}: InterviewTrailProps) {
  const { t } = useTranslation();
  if (total <= 1) return null;

  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel={t('ninoInterview.trail.label')}
      accessibilityValue={{ min: 1, max: total, now: Math.min(current + 1, total) }}
      className="flex-row items-center justify-center gap-2 py-2"
    >
      {Array.from({ length: total }, (_, position) => (
        <View
          key={position}
          testID={`${testID}-dot-${position}`}
          className={cn('h-[6px] rounded-full', dotClasses(position, current))}
        />
      ))}
    </View>
  );
}
