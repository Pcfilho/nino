import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { RATING_TAGS } from '@nino/shared';

import { Text } from './Text';
import { cn } from '@/lib/cn';

/**
 * Derivado da constante de `@nino/shared`, e não redigitado: uma tag nova lá entra aqui sozinha.
 * O pacote não exporta o tipo hoje (só `RATING_TAGS` e `ratingTagSchema`), e criá-lo obrigaria a
 * rebuildar o `dist` que o Metro consome.
 */
export type RatingTag = (typeof RATING_TAGS)[number];

export interface CartoonReasonStepProps {
  /** Pergunta do motivo. Vem resolvida (`t()`) do chamador: cada porta fala do seu jeito. */
  question: string;
  hint: string;
  continueLabel: string;
  /** Prefixo dos `testID` — cada porta mantém os seus, então as cercas não se confundem. */
  testIDPrefix: string;
  onConfirm: (tags: RatingTag[]) => void;
}

/**
 * O passo "por quê" da regeração, COMPARTILHADO pelas duas portas que pedem outro cartoon: o
 * sheet da casa anônima (#347) e o CTA do Perfil (#369).
 *
 * Existe extraído, e não copiado, por uma razão de DADO e não de código: as duas portas escrevem
 * no MESMO conjunto de tags (`RATING_TAGS`), e duas listas paralelas divergiriam na primeira tag
 * nova — aí a leitura do motivo passaria a depender de qual tela o tutor tocou, que é o mesmo
 * envenenamento de pesquisa que a ordem de perguntas do §11.6 evita.
 *
 * ⚠️ Este componente é SÓ o motivo. Ele não sabe, e não pode saber, de qual pet é o cartoon —
 * essa pergunta é do chamador. Na casa anônima ela é explícita (o sheet de duas etapas do #347);
 * no Perfil ela já está respondida pelo contexto (o tutor está DENTRO do perfil daquele pet).
 * Quem colar uma pergunta de "de quem" aqui dentro reintroduz a decisão recusada §11.6.
 */
export function CartoonReasonStep({
  question,
  hint,
  continueLabel,
  testIDPrefix,
  onConfirm,
}: CartoonReasonStepProps) {
  const { t } = useTranslation();
  const [tags, setTags] = useState<RatingTag[]>([]);

  function toggleTag(tag: RatingTag) {
    setTags((current) =>
      current.includes(tag) ? current.filter((entry) => entry !== tag) : [...current, tag],
    );
  }

  return (
    <ScrollView
      className="pb-6"
      testID={`${testIDPrefix}-reason`}
      showsVerticalScrollIndicator={false}
    >
      <Text className="text-xl font-bold text-foreground">{question}</Text>
      <Text className="mt-2 text-sm text-muted-foreground">{hint}</Text>
      <View className="mt-4 flex-row flex-wrap gap-2" testID={`${testIDPrefix}-tags`}>
        {RATING_TAGS.map((tag) => (
          <Pressable
            key={tag}
            testID={`${testIDPrefix}-tag-${tag}`}
            accessibilityRole="button"
            onPress={() => toggleTag(tag)}
            className={cn(
              'rounded-full border border-border px-4 py-2',
              tags.includes(tag) ? 'bg-accent' : 'bg-muted',
            )}
          >
            <Text
              className={cn(
                'text-sm',
                tags.includes(tag) ? 'text-accent-foreground' : 'text-foreground',
              )}
            >
              {t(`rating.tag.${tag}`)}
            </Text>
          </Pressable>
        ))}
      </View>
      {/* CTA único e sempre habilitado: a tag é opcional. Exigir motivo para deixar o tutor
          gerar de novo transformaria a pesquisa em pedágio, que é a mesma família da decisão
          recusada §11.5. */}
      <Pressable
        testID={`${testIDPrefix}-continue`}
        accessibilityRole="button"
        onPress={() => onConfirm(tags)}
        className="mt-5 items-center rounded-full bg-primary px-6 py-4"
      >
        <Text className="font-semibold text-primary-foreground">{continueLabel}</Text>
      </Pressable>
    </ScrollView>
  );
}
