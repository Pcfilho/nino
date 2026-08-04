import type { NinoPose } from '@nino/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { Button, NinoGuide } from '@/components/ui';

export interface StepShellProps {
  /** A fala do Nino. Ele CONDUZ a entrevista (spec-06 §9.5): não é formulário com mascote ao lado. */
  message: string;
  expression?: NinoPose;
  children: ReactNode;
  /** Ausente = passo sem pergunta (o plano). Presente = a pergunta é pulável, sempre. */
  onSkip?: () => void;
  /** Ausente no primeiro passo. Presente = dá pra voltar e corrigir uma resposta. */
  onBack?: () => void;
  testID: string;
}

/**
 * O corpo de um passo da entrevista. Continua LOCAL da tela (e não em `components/ui`) porque
 * ele conhece o funil: pular, voltar e o mascote que conduz. O que nele era genérico
 * (`ChoiceList`, `TraitChip`) já virou primitivo do DS.
 *
 * Voltar e pular são `ghost` (`padroes-de-tela.md` §5: "terciária, recuo, agora não") em vez do
 * link de texto que estavam: os dois ficavam abaixo do alvo de toque de 44pt do HIG, e pular é
 * justamente o gesto que a ADR 0007 não pode deixar difícil.
 */
export function StepShell({
  message,
  expression = 'guiando',
  children,
  onSkip,
  onBack,
  testID,
}: StepShellProps) {
  const { t } = useTranslation();
  return (
    <View className="flex-1" testID={testID}>
      {/* spec-06 §9.5: "em nenhum momento a única porta é para a frente". Um toque errado numa
          opção não pode ser definitivo. */}
      {onBack ? (
        <View className="self-start">
          <Button
            variant="ghost"
            accessibilityLabel={t('common.back')}
            testID={`${testID}-back`}
            onPress={onBack}
            title={t('common.back')}
          />
        </View>
      ) : null}
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-5 pb-5"
        showsVerticalScrollIndicator={false}
      >
        <NinoGuide message={message} expression={expression} variant="stage" />
        {children}
      </ScrollView>
      {onSkip ? (
        <Button
          variant="ghost"
          testID={`${testID}-skip`}
          onPress={onSkip}
          title={t('ninoInterview.skip')}
        />
      ) : null}
    </View>
  );
}
