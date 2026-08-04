import { useEffect } from 'react';
import { Dimensions, Modal, Pressable, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

const SCREEN_HEIGHT = Dimensions.get('window').height;

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  height?: number;
}

export function BottomSheet({ visible, onClose, children, height }: BottomSheetProps) {
  const sheetHeight = height ?? SCREEN_HEIGHT * 0.4;
  const translateY = useSharedValue(sheetHeight);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      translateY.value = withSpring(0, { damping: 18, stiffness: 160 });
      backdropOpacity.value = withTiming(1, { duration: 200 });
    } else {
      translateY.value = withTiming(sheetHeight, { duration: 200 });
      backdropOpacity.value = withTiming(0, { duration: 200 });
    }
  }, [visible, sheetHeight, translateY, backdropOpacity]);

  const pan = Gesture.Pan()
    .onChange((e) => { translateY.value = Math.max(0, translateY.value + e.changeY); })
    .onEnd((e) => {
      if (translateY.value > sheetHeight / 3 || e.velocityY > 800) {
        translateY.value = withTiming(sheetHeight, { duration: 200 });
        backdropOpacity.value = withTiming(0, { duration: 200 });
        runOnJS(onClose)();
      } else {
        translateY.value = withSpring(0, { damping: 18, stiffness: 160 });
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdropOpacity.value }));

  if (!visible) return null;
  // Modal nativo (#186): um header nativo (react-native-screens, `headerLargeTitle`) vive numa
  // camada UIKit/View separada da árvore JS da tela — nenhum z-index de View a derruba. `Modal`
  // renderiza numa janela nativa própria, sempre acima de qualquer header, sem tocar na
  // animação/gesto (que continua 100% no reanimated/gesture-handler de dentro do Modal).
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} testID="bottom-sheet-modal">
      <View className="absolute inset-0 z-50" pointerEvents="box-none">
        <Animated.View style={backdropStyle} className="absolute inset-0 bg-black/60">
          <Pressable testID="bottom-sheet-backdrop" className="flex-1" onPress={onClose} />
        </Animated.View>
        <GestureDetector gesture={pan}>
          <Animated.View style={[sheetStyle, { height: sheetHeight }]} className="absolute bottom-0 left-0 right-0 rounded-t-lg bg-secondary px-5 pt-3">
            <View className="mb-3 h-1 w-12 self-center rounded-full bg-border" />
            {children}
          </Animated.View>
        </GestureDetector>
      </View>
    </Modal>
  );
}
