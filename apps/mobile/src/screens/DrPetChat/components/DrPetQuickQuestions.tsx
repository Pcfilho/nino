import type { Species } from '@nino/shared';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { Chip } from '@/components/ui';

export interface DrPetQuickQuestionsProps {
  species: Species;
  onSelect: (question: string, id: string) => void;
}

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
