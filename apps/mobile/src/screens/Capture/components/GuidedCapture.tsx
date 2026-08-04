import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { FloatingSurface, Loading, SFSymbol, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { trackWithSession } from '@/lib/analytics';

const SHUTTER_SIZE = 78;

interface GuidedCaptureProps {
  onCaptured: (dataUrl: string) => void;
  onCancel: () => void;
  onPermissionDenied: () => void;
}

// Captura guiada (#6) — expo-camera embutido (não Vision Camera: decisão do Maestro, evita
// config nativa nova) com overlay simples (moldura + dica de texto). Sem detecção automática
// de pet no frame — isso é IA server-side futura, fora do escopo aqui (o vision check já
// acontece no pipeline v7 do backend, na geração em si).
export function GuidedCapture({ onCaptured, onCancel, onPermissionDenied }: GuidedCaptureProps) {
  const { t } = useTranslation();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [capturing, setCapturing] = useState(false);

  // Pede a permissão uma vez ao montar — o warm-up (#17/M22) já aconteceu 1 nível acima, em
  // capture.tsx, antes deste componente sequer montar (só abre guiado depois de aceitar o
  // warm-up ou já tê-lo visto). canAskAgain:false = negada permanente → não insiste no prompt.
  const requestedRef = useRef(false);
  useEffect(() => {
    if (!permission || permission.granted || requestedRef.current) return;
    requestedRef.current = true;
    if (!permission.canAskAgain) {
      onPermissionDenied();
      return;
    }
    void requestPermission().then((result) => {
      if (!result.granted) onPermissionDenied();
    });
  }, [permission, requestPermission, onPermissionDenied]);

  // capture_started (#6) dispara uma vez, quando a câmera guiada de fato tem permissão e vai
  // aparecer pro usuário — não no tap do botão de entrada (esse é o funil de #4, se algum dia
  // fizer sentido separar intenção de permissão concedida).
  const trackedStartedRef = useRef(false);
  useEffect(() => {
    if (permission?.granted && !trackedStartedRef.current) {
      trackedStartedRef.current = true;
      trackWithSession('capture_started');
    }
  }, [permission?.granted]);

  async function handleShutter() {
    if (!cameraRef.current || capturing || !cameraReady) return;
    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ base64: true, quality: 0.8 });
      if (!photo?.base64) return;
      trackWithSession('photo_taken');
      onCaptured(`data:image/jpeg;base64,${photo.base64}`);
    } catch {
      // Simulador iOS/emulador sem câmera real → takePictureAsync pode falhar. Degrada sem
      // crashar, mesmo padrão do fluxo antigo (ImagePicker.launchCameraAsync).
      onPermissionDenied();
    } finally {
      setCapturing(false);
    }
  }

  if (!permission?.granted) {
    return (
      <View className="mt-8 items-center" testID="guided-camera-waiting">
        <Loading testID="guided-camera-waiting-loading" />
      </View>
    );
  }

  return (
    <View className="mt-4 flex-1 items-center" testID="guided-camera">
      <View className="w-full flex-1 overflow-hidden rounded-3xl bg-muted">
        <CameraView
          ref={cameraRef}
          style={{ width: '100%', height: '100%' }}
          facing="back"
          onCameraReady={() => setCameraReady(true)}
          testID="guided-camera-view"
        >
          <View className="flex-1 items-center justify-center">
            {/* Squircle tracejada (spec-06 §4) — silhueta-guia, nunca sólida (deixa a câmera
                visível por dentro); borderCurve junto com o raio, mesmo padrão do Card/FloatingSurface. */}
            <View
              testID="guided-camera-frame"
              style={{
                width: 224,
                height: 224,
                borderRadius: 42,
                borderCurve: 'continuous',
                borderWidth: 3,
                borderStyle: 'dashed',
                borderColor: colors.accent,
              }}
            />
          </View>

          {/* Dica flutuando sobre a câmera (spec-06 §4) — único glass do corredor de captura,
              controle sobre mídia (nota design-liquid-glass-nino-g). */}
          <View pointerEvents="none" className="absolute inset-x-0 top-6 items-center px-6">
            <FloatingSurface testID="guided-camera-hint">
              <View className="rounded-card bg-night/25 px-4 py-2">
                <Text className="text-center text-sm text-background">{t('capture.guidedHint')}</Text>
              </View>
            </FloatingSurface>
          </View>
        </CameraView>
      </View>

      <View className="mb-2 mt-4 flex-row items-center gap-3">
        <Pressable
          testID="guided-camera-cancel"
          onPress={onCancel}
          accessibilityLabel={t('common.back')}
          className="h-11 w-11 items-center justify-center rounded-full bg-muted"
        >
          <SFSymbol name="chevron.left" color={colors.foreground} />
        </Pressable>
        {/* Shutter clássico (spec-06 §4) — círculo branco com anel translúcido, reconhecível
            sem ler; substitui a pílula com texto. */}
        <Pressable
          testID="guided-camera-shutter"
          disabled={!cameraReady || capturing}
          onPress={() => void handleShutter()}
          accessibilityLabel={t('capture.shutter')}
          style={{
            width: SHUTTER_SIZE,
            height: SHUTTER_SIZE,
            borderRadius: SHUTTER_SIZE / 2,
            borderWidth: 4,
            borderColor: `${colors.card}88`,
            backgroundColor: colors.card,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {capturing ? <Loading testID="guided-camera-shutter-busy" /> : null}
        </Pressable>
      </View>
    </View>
  );
}
