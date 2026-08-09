import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Card, Text } from '@/components/ui';

import type { CarePlanItem, CarePlanItemId } from '../carePlan';

export interface CarePlanCardProps {
  item: CarePlanItem;
  params: Record<string, string>;
  onAction?: (id: CarePlanItemId) => void;
}

export function CarePlanCard({ item, params, onAction }: CarePlanCardProps) {
  const { t } = useTranslation();
  const action = item.actionKey && onAction ? item.actionKey : null;
  return (
    <Card testID={`care-plan-${item.id}`}>
      <Text className="font-semibold text-foreground">{t(item.titleKey, params)}</Text>
      <View className="mt-2 gap-1">
        {item.bodyKeys.map((key) => (
          <Text key={key} className="text-sm text-ink-soft">
            {t(key, params)}
          </Text>
        ))}
      </View>
      {action ? (
        <View className="mt-3 self-start">
          <Button
            variant="ghost"
            testID={`care-plan-${item.id}-action`}
            onPress={() => onAction?.(item.id)}
            title={t(action, params)}
          />
        </View>
      ) : null}
    </Card>
  );
}
