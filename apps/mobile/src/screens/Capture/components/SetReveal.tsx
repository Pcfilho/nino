import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Banner, Button, Text } from '@/components/ui';
import type { SetPortrait } from '@/hooks/useGeneration';

import { SetPortraitTile } from './SetPortraitTile';

interface SetRevealProps {
  jobId: string | null;
  portraits: SetPortrait[];
  submitted: boolean;
  errorKey: string | null;
  onSubmitSamePet: (samePet: boolean) => void;
}

/**
 * O grid das 5 expressões (#114) e o rating de nível-set.
 *
 * Só nasce de `dev-generate-set`, atrás de `__DEV__`: é a superfície de calibragem do pipeline,
 * não um estado do funil. Fica separada do reveal single por isso — o `SingleReveal` carrega a
 * coreografia do "uau" (spec-01), e nada disso se aplica a um contato-folha de QA.
 */
export function SetReveal({
  jobId,
  portraits,
  submitted,
  errorKey,
  onSubmitSamePet,
}: SetRevealProps) {
  const { t } = useTranslation();

  return (
    <View className="mt-6 items-center" testID="capture-reveal-set">
      <View className="flex-row flex-wrap justify-center gap-3" testID="set-grid">
        {portraits.map((portrait) => (
          <SetPortraitTile key={portrait.expression} jobId={jobId} portrait={portrait} />
        ))}
      </View>

      {submitted ? (
        <Text className="mt-5 font-semibold text-foreground" testID="set-rating-enviado">
          {t('rating.set.enviado')}
        </Text>
      ) : (
        <View className="mt-5 w-full items-center gap-3" testID="set-rating-block">
          <Text role="body">{t('rating.set.title')}</Text>

          <View className="flex-row gap-3">
            <Button
              testID="set-rating-sim"
              onPress={() => onSubmitSamePet(true)}
              title={t('rating.set.sim')}
            />
            <Button
              testID="set-rating-nao"
              variant="secondary"
              onPress={() => onSubmitSamePet(false)}
              title={t('rating.set.nao')}
            />
          </View>

          {errorKey ? (
            <Banner testID="set-rating-error" tone="error" message={t(errorKey)} />
          ) : null}
        </View>
      )}
    </View>
  );
}
