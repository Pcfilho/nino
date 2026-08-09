import { View } from 'react-native';

import { DRPET_DISCLAIMER } from '@nino/shared';

import { SFSymbol, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';

export function DrPetDisclaimer() {
  return (
    <View
      className="flex-row items-start gap-2 border-b border-border bg-mint-soft px-6 py-3"
      testID="dr-pet-disclaimer"
    >
      <SFSymbol name="stethoscope" size={16} color={colors['sage-ink']} fallback={<Text>🩺</Text>} />
      <Text className="flex-1 text-xs text-sage-ink">{DRPET_DISCLAIMER}</Text>
    </View>
  );
}
