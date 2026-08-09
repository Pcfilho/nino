import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { RATING_TAGS } from '@nino/shared';

import { Text } from './Text';
import { cn } from '@/lib/cn';

export type RatingTag = (typeof RATING_TAGS)[number];

export interface CartoonReasonStepProps {
  question: string;
  hint: string;
  continueLabel: string;
  testIDPrefix: string;
  onConfirm: (tags: RatingTag[]) => void;
}

export function CartoonReasonStep({
  question,
  hint,
  continueLabel,
  testIDPrefix,
  onConfirm,
}: CartoonReasonStepProps) {
  const { t } = useTranslation();
  const [tags, setTags] = useState<RatingTag[]>([]);

  function toggleTag(tag: RatingTag) {
    setTags((current) =>
      current.includes(tag) ? current.filter((entry) => entry !== tag) : [...current, tag],
    );
  }

  return (
    <ScrollView
      className="pb-6"
      testID={`${testIDPrefix}-reason`}
      showsVerticalScrollIndicator={false}
    >
      <Text className="text-xl font-bold text-foreground">{question}</Text>
      <Text className="mt-2 text-sm text-muted-foreground">{hint}</Text>
      <View className="mt-4 flex-row flex-wrap gap-2" testID={`${testIDPrefix}-tags`}>
        {RATING_TAGS.map((tag) => (
          <Pressable
            key={tag}
            testID={`${testIDPrefix}-tag-${tag}`}
            accessibilityRole="button"
            onPress={() => toggleTag(tag)}
            className={cn(
              'rounded-full border border-border px-4 py-2',
              tags.includes(tag) ? 'bg-accent' : 'bg-muted',
            )}
          >
            <Text
              className={cn(
                'text-sm',
                tags.includes(tag) ? 'text-accent-foreground' : 'text-foreground',
              )}
            >
              {t(`rating.tag.${tag}`)}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        testID={`${testIDPrefix}-continue`}
        accessibilityRole="button"
        onPress={() => onConfirm(tags)}
        className="mt-5 items-center rounded-full bg-primary px-6 py-4"
      >
        <Text className="font-semibold text-primary-foreground">{continueLabel}</Text>
      </Pressable>
    </ScrollView>
  );
}
