import type { Species } from '@nino/shared';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { Chip } from '@/components/ui';

export interface DrPetQuickQuestionsProps {
  species: Species;
  /** Recebe o TEXTO já resolvido (é ele que vira mensagem) e o id, que é o que vai pro analytics. */
  onSelect: (question: string, id: string) => void;
}

// V1 = 3 fixas por espécie (spec-07 §4). O contexto dinâmico ("o peso de ontem está bom?" se
// pesou ontem) é V1.1 e depende de registro real; fixar 3 agora é o que faz o vazio virar
// "3 caminhos prontos" sem inventar dado que a tela não tem.
//
// O GLIFO mora aqui, não na i18n: ele é ícone do chip (o papel que o `icon` do `Chip` cumpriria
// se SF Symbols não fossem iOS-only), e a regra de voz que proíbe emoji no meio da frase
// (`copy-voice-pt-br.md` §2.8) fala de COPY. Mantê-lo fora da string também deixa a tradução en
// herdar o mesmo ícone de graça.
const QUESTIONS: Record<Species, readonly { id: string; glyph: string }[]> = {
  dog: [
    { id: 'food', glyph: '🍌' },
    { id: 'deworming', glyph: '🗓️' },
    { id: 'weight', glyph: '⚖️' },
  ],
  cat: [
    { id: 'food', glyph: '🐟' },
    { id: 'hairball', glyph: '🧶' },
    { id: 'weight', glyph: '⚖️' },
  ],
};

/**
 * Perguntas rápidas (spec-07 §4): **tocar ENVIA**, não preenche o campo. É a diferença entre um
 * atalho de digitação e um caminho de 1 toque até o valor, e é o ponto inteiro da peça.
 */
export function DrPetQuickQuestions({ species, onSelect }: DrPetQuickQuestionsProps) {
  const { t } = useTranslation();
  const questions = QUESTIONS[species];

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerClassName="flex-row gap-2"
      testID="dr-pet-quick-questions"
    >
      {questions.map(({ id, glyph }) => {
        const question = t(`drPet.quickQuestions.${species}.${id}`);
        return (
          <Chip
            key={id}
            testID={`dr-pet-quick-question-${id}`}
            label={`${glyph} ${question}`}
            onPress={() => onSelect(question, id)}
          />
        );
      })}
    </ScrollView>
  );
}
