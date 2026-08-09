import type { NinoPose } from '@nino/shared';
import { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Avatar, Text } from '@/components/ui';
import { useReduceMotion } from '@/hooks/useReduceMotion';

const PREVIEW_POSES: readonly NinoPose[] = ['happy', 'celebrating', 'resting'];

const TILE_SIZE = 104;
const ENTRANCE_MS = 250;
const STAGGER_MS = 80;
const RISE_DISTANCE = 8;

export function ArchetypePreview({ caption }: { caption: string }) {
  return (
    <View className="gap-2" testID="paywall-preview">
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3"
      >
        {PREVIEW_POSES.map((pose, index) => (
          <PreviewTile key={pose} pose={pose} index={index} />
        ))}
      </ScrollView>
      <Text role="caption">{caption}</Text>
    </View>
  );
}

function PreviewTile({ pose, index }: { pose: NinoPose; index: number }) {
  const reduceMotion = useReduceMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(index * STAGGER_MS, withTiming(1, { duration: ENTRANCE_MS }));
  }, [index, progress, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * RISE_DISTANCE }],
  }));

  return (
    <Animated.View style={style}>
      <View
        testID={`paywall-preview-${pose}`}
        className="items-center justify-center rounded-card bg-mint-soft p-3"
        style={{ borderCurve: 'continuous' }}
      >
        <Avatar size={TILE_SIZE} fallbackPose={pose} />
      </View>
    </Animated.View>
  );
}
