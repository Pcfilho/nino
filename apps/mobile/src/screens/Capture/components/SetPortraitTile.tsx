import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { RATING_TAGS } from '@nino/shared';

import { Button, Chip, Text } from '@/components/ui';
import type { SetPortrait } from '@/hooks/useGeneration';
import { useRating } from '@/hooks/useRating';

const TILE_IMAGE_SIZE = 140;

/**
 * Um retrato do grid de expressões (#114) com o rating por peça.
 *
 * Superfície de DEV: o grid só nasce de `dev-generate-set`, que vive atrás de `__DEV__`. É por
 * isso que o erro por peça continua sendo uma legenda e não um `Banner` — um aviso de 4pt de
 * padding com ícone não cabe num tile de 45% de largura, e a regra "erro é Banner" existe para o
 * aviso de tela, que aqui é o `set-rating-error` do bloco de baixo.
 */
export function SetPortraitTile({
  jobId,
  portrait,
}: {
  jobId: string | null;
  portrait: SetPortrait;
}) {
  const { t } = useTranslation();
  const { submit, submitted, errorKey: ratingErrorKey } = useRating();
  const [verdict, setVerdict] = useState<'legal' | 'ruim' | null>(null);
  const [tags, setTags] = useState<string[]>([]);

  function toggleTag(tag: string) {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t2) => t2 !== tag) : [...prev, tag]));
  }

  function submitTileRating() {
    if (!jobId || !verdict) return;
    void submit(jobId, { expression: portrait.expression, verdict, tags });
  }

  return (
    <View className="w-[45%] items-center" testID={`set-tile-${portrait.expression}`}>
      <Image
        source={{ uri: portrait.url }}
        style={{ width: TILE_IMAGE_SIZE, height: TILE_IMAGE_SIZE }}
        contentFit="contain"
      />
      <Text className="mt-1 text-xs text-muted-foreground">
        {t(`rating.expression.${portrait.expression}`)}
      </Text>

      {submitted ? (
        <Text
          className="mt-1 text-xs font-semibold text-foreground"
          testID={`set-tile-enviado-${portrait.expression}`}
        >
          {t('rating.enviado')}
        </Text>
      ) : (
        <>
          {/* Escolher entre dois vereditos é SELEÇÃO, não ação — logo `Chip`, e o selecionado
              nunca é `bg-primary` (critério 7 de `hierarquia-de-botoes.md`): a pílula laranja é
              do CTA, e enquanto qualquer `Pressable` arredondado podia ser laranja, "um CTA por
              tela" não era contável. */}
          <View className="mt-2 flex-row gap-2">
            <Chip
              testID={`set-tile-legal-${portrait.expression}`}
              label={t('rating.legal')}
              selected={verdict === 'legal'}
              onPress={() => setVerdict('legal')}
            />
            <Chip
              testID={`set-tile-ruim-${portrait.expression}`}
              label={t('rating.ruim')}
              selected={verdict === 'ruim'}
              onPress={() => setVerdict('ruim')}
            />
          </View>

          {verdict === 'ruim' ? (
            <View
              className="mt-2 flex-row flex-wrap justify-center gap-2"
              testID={`set-tile-tags-${portrait.expression}`}
            >
              {RATING_TAGS.map((tag) => (
                <Chip
                  key={tag}
                  testID={`set-tile-tag-${portrait.expression}-${tag}`}
                  label={t(`rating.tag.${tag}`)}
                  selected={tags.includes(tag)}
                  onPress={() => toggleTag(tag)}
                />
              ))}
            </View>
          ) : null}

          {ratingErrorKey ? (
            <Text
              className="mt-1 text-xs text-destructive"
              testID={`set-tile-error-${portrait.expression}`}
            >
              {t(ratingErrorKey)}
            </Text>
          ) : null}

          {/* O `mt-2` fica no wrapper e não no `Button`: `Button` monta a própria `className` e
              depois espalha `...rest`, então uma className vinda de fora APAGARIA as classes da
              variante em silêncio. */}
          <View className="mt-2">
            <Button
              testID={`set-tile-submit-${portrait.expression}`}
              disabled={!verdict}
              onPress={submitTileRating}
              title={t('rating.enviar')}
            />
          </View>
        </>
      )}
    </View>
  );
}
