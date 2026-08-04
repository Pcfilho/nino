import { View } from 'react-native';

import { DRPET_DISCLAIMER } from '@nino/shared';

import { SFSymbol, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';

// Disclaimer CFMV fixo (#203): sempre visível, sem modal/popover/ação extra pra revelar. O texto
// vem de `@nino/shared` e não daqui: é texto REGULATÓRIO, então ele não passa pela i18n nem por
// reescrita de voz — o mesmo literal que o backend carimba em cada resposta.
// #195 (Lupa): precisa ser o item 0 de um ScrollView com stickyHeaderIndices={[0]} +
// contentInsetAdjustmentBehavior="automatic" (ver DrPetChat/index.tsx) — como View irmã solta do
// ScrollView (versão anterior, padding manual de insets.top), não participava do inset
// automático do headerLargeTitle nativo: insets.top cobre só a status bar, não a altura real do
// header expandido, então ele sobrepunha o banner na abertura da tela (Native Tabs + Stack
// aninhado não empurra conteúdo pro header sozinho — comentário original do #234 B2 residual).
// #229: tom verde-sálvia do protótipo (bg-mint-soft) no lugar do bg-secondary neutro — reforça a
// cor semântica "informação de saúde/confiança" em vez de um banner cinza qualquer.
export function DrPetDisclaimer() {
  return (
    <View
      className="flex-row items-start gap-2 border-b border-border bg-mint-soft px-6 py-3"
      testID="dr-pet-disclaimer"
    >
      <SFSymbol name="stethoscope" size={16} color={colors['sage-ink']} fallback={<Text>🩺</Text>} />
      <Text className="flex-1 text-xs text-sage-ink">{DRPET_DISCLAIMER}</Text>
    </View>
  );
}
