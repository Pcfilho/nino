import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Card, Text } from '@/components/ui';

// #502: a lacuna §5.3 de `docs/design/navegacao.md` fechou — o paywall mora em
// `(tabs)/(pet-profile)/paywall.tsx` (balde 2). Esta é a SEGUNDA porta que
// `docs/product/monetization.md` nomeia (CTA de conversão nº3, "limite do Dr. Pet"), e a única
// além da linha permanente do Perfil. O `source` viaja como param porque a mesma tela precisa
// dizer de qual porta veio a conversão.
//
// Ela mora AQUI, e não no `DrPetChat`, porque o convite é do CARD: o teto de cota é o momento em
// que ele existe, e passar a decisão para a tela reabriria a pergunta "quem liga a prop?" que a
// #502 veio responder. Quem quiser outro destino continua podendo passar `onPressUpgrade`.
const openPaywall = () => router.push({ pathname: '/paywall', params: { source: 'dr_pet_quota' } });

export interface DrPetQuotaCardProps {
  isPro: boolean;
  personaName: string;
  /**
   * Sobrescreve o destino do convite. O default abre o paywall (`openPaywall`, acima) — a porta
   * que a #502 instalou. Continua existindo como prop porque é ela que torna o convite testável
   * sem navegador montado.
   */
  onPressUpgrade?: () => void;
}

/**
 * O card que ocupa o LUGAR do input quando a cota do dia fecha (spec-07 §6 e §6b).
 *
 * Card e não modal: modal bloqueia a tela inteira e transforma um limite de custo em parede. Aqui
 * o histórico continua rolável logo acima, que é a parte do produto que nunca foi paga.
 *
 * As duas metades divergem numa coisa só, e ela é estrutural (ADR 0007 §3): **pro não recebe
 * upsell** — já paga. No lugar do convite entra o encaminhamento CFMV, porque uso intenso pode
 * ser preocupação real de saúde, e o teto é o momento certo de reforçar o veterinário de verdade.
 */
export function DrPetQuotaCard({
  isPro,
  personaName,
  onPressUpgrade = openPaywall,
}: DrPetQuotaCardProps) {
  const { t } = useTranslation();

  return (
    <View className="border-t border-border bg-background px-6 pb-2 pt-3">
      <Card testID="dr-pet-quota-card" className="gap-3 border-sage/40">
        <Text className="text-sm text-foreground">
          {isPro
            ? t('drPet.quota.pro.body', { persona: personaName })
            : t('drPet.quota.free.body', { persona: personaName })}
        </Text>
        {isPro ? (
          <Text role="caption" testID="dr-pet-quota-handoff">
            {t('drPet.quota.pro.handoff')}
          </Text>
        ) : (
          // Outline (`secondary`), nunca a pílula laranja cheia: upsell dentro do espaço de
          // confiança é convite, não pressão (spec-07 §6, ADR 0007 §3).
          <Button
            testID="dr-pet-quota-cta"
            variant="secondary"
            title={t('drPet.quota.free.cta')}
            onPress={onPressUpgrade}
          />
        )}
      </Card>
    </View>
  );
}
