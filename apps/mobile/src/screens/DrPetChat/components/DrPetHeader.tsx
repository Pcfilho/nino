import { Image } from 'expo-image';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { Avatar, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';

const AVATAR_SIZE = 46;

export interface DrPetHeaderProps {
  personaName: string;
  subtitle: string;
  portraitUri?: string | null;
  online: boolean;
  statusLabel: string;
}

function DrPetJaleco({ portraitUri, label }: { portraitUri?: string | null; label: string }) {
  return (
    <View
      testID="dr-pet-avatar"
      className="overflow-hidden rounded-full"
      style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}
    >
      {portraitUri ? (
        <>
          <View
            className="absolute"
            style={{ inset: 0 }}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Svg width={AVATAR_SIZE} height={AVATAR_SIZE} viewBox="0 0 46 46">
              <Defs>
                <RadialGradient id="dr-pet-avatar-disc" cx="50%" cy="38%" r="70%">
                  <Stop offset="0%" stopColor={colors['peach-highlight']} />
                  <Stop offset="100%" stopColor={colors['brand-peach']} />
                </RadialGradient>
              </Defs>
              <Circle cx={23} cy={23} r={23} fill="url(#dr-pet-avatar-disc)" />
            </Svg>
          </View>
          <Image
            testID="dr-pet-avatar-portrait"
            source={{ uri: portraitUri }}
            style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}
            contentFit="cover"
            accessibilityLabel={label}
          />
        </>
      ) : (
        <Avatar testID="dr-pet-avatar-fallback" size={AVATAR_SIZE} />
      )}
      <View
        className="absolute"
        style={{ inset: 0 }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Svg width={AVATAR_SIZE} height={AVATAR_SIZE} viewBox="0 0 46 46">
          <Ellipse cx={23} cy={50} rx={19} ry={11} fill={colors.card} />
          <Circle cx={32} cy={42} r={3} fill={colors.mint} />
        </Svg>
      </View>
    </View>
  );
}

export function DrPetHeader({
  personaName,
  subtitle,
  portraitUri,
  online,
  statusLabel,
}: DrPetHeaderProps) {
  return (
    <View className="flex-row items-center gap-3" testID="dr-pet-persona">
      <DrPetJaleco portraitUri={portraitUri} label={personaName} />
      <View className="flex-1">
        <Text className="font-bold text-foreground">{personaName}</Text>
        <Text role="caption">{subtitle}</Text>
      </View>
      <View className="flex-row items-center gap-2" testID="dr-pet-status">
        {online ? <View testID="dr-pet-status-dot" className="h-2 w-2 rounded-full bg-mint" /> : null}
        <Text className={online ? 'text-xs text-sage-ink' : 'text-xs text-ink-soft'}>
          {statusLabel}
        </Text>
      </View>
    </View>
  );
}
