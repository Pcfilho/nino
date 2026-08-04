import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { SFSymbol, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';

/**
 * As três variantes de copy da spec-11 §4. `night` casa com o `sleeping` do bond card
 * (spec-08 §1) e `freeDay` é o dia sem nada agendado — nos dois a contagem some, porque contar
 * zero cuidado confirmado como conquista seria elogio vazio.
 */
export type AllDoneSealVariant = 'day' | 'freeDay' | 'night';

export interface AllDoneSealProps {
  variant: AllDoneSealVariant;
  /** Cuidados confirmados hoje. Só aparece na variante `day`. */
  confirmedToday: number;
  testID?: string;
}

/**
 * O selo "Tudo em dia por hoje" — ROW COMPACTA, nunca card-herói (spec-11 §4/§10): o herói do
 * palco é o bond card, e um segundo bloco grande dividiria a atenção do prêmio.
 *
 * Teal/menta, nunca laranja: é a cor de "cuidado registrado" (par do botão `confirm`), e laranja
 * aqui leria como tarefa a fazer justamente no estado em que não há nada a fazer.
 */
export function AllDoneSeal({
  variant,
  confirmedToday,
  testID = 'daily-digest-seal',
}: AllDoneSealProps) {
  const { t } = useTranslation();
  const title =
    variant === 'night'
      ? t('dailyDigest.allDone.nightTitle')
      : variant === 'freeDay'
        ? t('dailyDigest.allDone.freeDayTitle')
        : t('dailyDigest.allDone.title');

  return (
    <View
      testID={testID}
      className="flex-row items-center gap-3 rounded-card bg-mint-soft px-4 py-3"
      style={{ borderCurve: 'continuous' }}
    >
      <SFSymbol name="checkmark.seal.fill" size={22} color={colors.confirm} />
      <View className="flex-1">
        <Text role="heading">{title}</Text>
        {variant === 'day' ? (
          // Plural de verdade (`_one`/`_other`), não sufixo fixo: é o defeito "1 cuidados" do
          // #248, que a spec-11 §4 nomeia como o que não pode ser reencenado.
          <Text className="mt-1 text-xs text-sage-ink" testID={`${testID}-count`}>
            {t('dailyDigest.allDone.count', { count: confirmedToday })}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
