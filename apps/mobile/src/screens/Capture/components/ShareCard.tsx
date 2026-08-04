import { Image } from 'expo-image';
import { forwardRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/components/ui';

export type ShareCardFormat = 'stories' | 'feed';

const DIMENSIONS: Record<ShareCardFormat, { width: number; height: number }> = {
  stories: { width: 270, height: 480 }, // 9:16
  feed: { width: 360, height: 360 }, // 1:1
};

// Lei de forma (#340, spec-06 §9.4): o watermark fica FORA da arte — faixa/rodapé do card,
// nunca sobreposição sobre o pet. O likeness é o presente; carimbo em cima do focinho
// desvaloriza exatamente o que a pessoa vai mostrar pros amigos. A faixa é descontada da
// altura da imagem para que o card mantenha a proporção declarada em DIMENSIONS — o arquivo
// salvo no rolo da câmera tem o mesmo enquadramento do compartilhado.
// TODO(#340, spec-06 §12.2): o DESENHO do watermark (faixa vs. margem, altura, tipografia,
// token de cor, e se a faixa deve alterar a proporção do arquivo salvo) é lacuna declarada —
// só o Paulo fecha. Até lá isto reusa o tratamento que já existia, sem redesenho.
export const WATERMARK_BAND_HEIGHT = 32;

interface ShareCardProps {
  portraitUrl: string;
  format: ShareCardFormat;
  children?: ReactNode;
}

// Motor de share (#5) — template único, renderizado no cliente e capturado via
// react-native-view-shot (`captureRef` num ref pra este View), com marca d'água discreta do
// Nino. `collapsable={false}` é necessário no Android: sem isso o otimizador de view flattening
// pode remover a view nativa que o view-shot precisa capturar.
export const ShareCard = forwardRef<View, ShareCardProps>(function ShareCard(
  { portraitUrl, format, children },
  ref,
) {
  const { t } = useTranslation();
  const { width, height } = DIMENSIONS[format];

  return (
    <View
      ref={ref}
      testID="share-card"
      collapsable={false}
      className="overflow-hidden rounded-card bg-background"
      style={{ width, height }}
    >
      <View style={{ width, height: height - WATERMARK_BAND_HEIGHT }}>
        <Image
          testID="share-card-art"
          source={{ uri: portraitUrl }}
          style={{ width, height: height - WATERMARK_BAND_HEIGHT }}
          contentFit="cover"
        />
        {children}
      </View>
      <View
        testID="share-card-watermark-band"
        className="w-full items-center justify-center bg-night"
        style={{ height: WATERMARK_BAND_HEIGHT }}
      >
        <Text testID="share-card-watermark" className="text-xs font-semibold text-background">
          {t('reveal.watermark')}
        </Text>
      </View>
    </View>
  );
});
