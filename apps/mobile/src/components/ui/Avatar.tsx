import type { NinoPose } from '@nino/shared';
import { Image } from 'expo-image';
import { View } from 'react-native';

import { NinoMascot } from './NinoMascot';

const DEFAULT_SIZE = 48;

export interface AvatarProps {
  testID?: string;
  uri?: string | null;
  size?: number;
  fallbackPose?: NinoPose;
}

export function Avatar({ testID, uri, size = DEFAULT_SIZE, fallbackPose = 'resting' }: AvatarProps) {
  return (
    <View
      testID={testID}
      className="items-center justify-center overflow-hidden rounded-full bg-muted"
      style={{ width: size, height: size }}
    >
      {uri ? (
        <Image
          testID={testID ? `${testID}-image` : undefined}
          source={{ uri }}
          style={{ width: size, height: size }}
          contentFit="cover"
        />
      ) : (
        <NinoMascot
          testID={testID ? `${testID}-fallback` : undefined}
          size={size}
          pose={fallbackPose}
        />
      )}
    </View>
  );
}
