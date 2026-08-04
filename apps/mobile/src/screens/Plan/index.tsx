import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import {
  Button,
  Card,
  NinoGuide,
  Screen,
  SectionHeader,
  SFSymbol,
  Text,
  type SFSymbolName,
} from '@/components/ui';
import { colors } from '@/constants/tokens';
import { trackWithSession } from '@/lib/analytics';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

const PLAN_ITEMS: { key: 'routine' | 'dose' | 'weight' | 'drPet'; icon: SFSymbolName }[] = [
  { key: 'routine', icon: 'heart.text.square.fill' },
  { key: 'dose', icon: 'bell.badge.fill' },
  { key: 'weight', icon: 'scalemass.fill' },
  { key: 'drPet', icon: 'stethoscope' },
];

// Etapa "plano personalizado" do M20 (#41): converte as respostas do quiz de onboarding num
// plano de cuidado com valor emocional, no pico pós-reveal.
//
// #375: o CTA daqui apontava para `/paywall`. Não aponta mais, e isso é DERIVAÇÃO de duas decisões
// do Paulo em 2026-07-22, não uma terceira: (1) a aterrissagem pós-funil é a tab Hoje; (2) o
// paywall sai do funil, porque o lock virou gancho no gesto de salvar. Com as duas, a aresta
// `Plan → /paywall` morre por consequência lógica.
//
// O DESTINO É O PORTÃO `/`, NÃO `/daily-digest` DIRETO, e isto foi corrigido depois de o review
// medir o estrago: `/plan` é, na prática, uma rota ANÔNIMA. O `reveal-plan-cta` que empurra pra cá
// renderiza só com `imageState === 'loaded'`, sem consultar sessão — e o tutor AUTENTICADO é
// levado embora do reveal pelo `replace('/nino-interview')` assim que o seed conclui. Quem sobra
// olhando este CTA é exatamente quem RECUSOU o signup, que é caminho legítimo (§9.5, ADR 0002).
//
// Mandar esse tutor direto pra `/daily-digest` o jogava contra o guard do #374: frame em branco
// enquanto a leitura do device assenta, e despejo em `/anon-home` — no pico emocional, sem
// explicação. E havia laço de verdade numa borda: com o save local falho, o destino anônimo é
// `/capture`, ou seja, "Continuar" devolvia o tutor ao reveal de onde ele veio.
//
// O portão resolve os dois casos com uma linha: autenticado com pet vai pra tab Hoje (que é a
// decisão do Paulo), autenticado sem pet cai no ramo de órfão, e anônimo vai pro destino do #347.
// Mesma doutrina do `/sign-in` (#478) e do guard de pet (#485): o portão sabe o que esta tela não
// sabe.
//
// `replace` e não `push` para não empilhar mais um passo de funil. Ressalva medida, para o
// comentário não mentir: no caminho real o `/plan` chega por `push` em cima de `/capture`, então o
// `replace` tira o `/plan` e a captura CONTINUA embaixo. Zerar a pilha do funil é trabalho da
// #377 (higiene de navegação), não desta issue.
//
// EFEITO COLATERAL QUE NÃO PODE PASSAR CALADO: esta era a ÚNICA porta para `/paywall` no app
// inteiro (medido: `grep -rn "'/paywall'" apps/mobile/src` não devolve mais nada fora de teste).
// A porta de substituição — o lock no gesto de salvar — ainda não existe. Está registrado em
// issue própria; o paywall não fica quebrado, fica INALCANÇÁVEL, que é diferente e é a decisão.
export function PlanScreen() {
  const { t } = useTranslation();
  const petName = useOnboardingStore((s) => s.petName);
  const name = petName.trim() || t('common.petFallbackName');

  const trackedRef = useRef(false);
  useEffect(() => {
    if (trackedRef.current) return;
    trackedRef.current = true;
    trackWithSession('plan_viewed');
  }, []);

  return (
    // `stage` (`padroes-de-tela.md` §3): é a última tela do funil (balde 4), e o gradiente quente
    // de tela inteira era o que faltava para ela não parecer uma lista de features sobre papel
    // branco. `p-0` porque a rolagem é minha — ver logo abaixo.
    <Screen variant="stage" testID="plan-screen" className="gap-0 p-0">
      {/* ScrollView e não `flex-1` fixo (#313): o `stage` do NinoGuide mede ~253pt (mascote 160 +
          sombra + balão de 3 linhas) contra os ~204pt do bloco mascote-96 + título + parágrafo que
          ele substitui, e a tela já gastava ~704pt dos ~711pt úteis de um 393×852. Sem scroll, os
          ~98pt a mais saem por baixo — cortando o último card do plano num aparelho comum, e o
          terceiro num 375×667. */}
      <ScrollView className="flex-1" contentContainerClassName="gap-5 px-6 py-6">
        <Text role="title" className="text-center">
          {t('plan.title', { name })}
        </Text>
        {/* `stage` é o veredito do censo de adoção do canon para esta tela
            (`docs/design/components/nino-guide.md:279`): a tela EXPLICA o plano e `plan.intro` já é
            primeira pessoa do Nino, só não estava no balão. `expression="happy"` preserva a cara
            que já estava na tela (default do NinoMascot), não escolhe pose nova. */}
        <View className="w-full items-center">
          <NinoGuide
            variant="stage"
            expression="happy"
            message={t('plan.intro', { name })}
            testID="plan-nino-guide"
          />
        </View>

        {/* O cabeçalho existe porque sem ele os quatro cards eram uma lista sem pergunta: o tutor
            via features soltas em vez da resposta a "e daqui pra frente, o que acontece?". */}
        <SectionHeader title={t('plan.sectionTitle')} testID="plan-section-header" />

        <View className="gap-3">
          {PLAN_ITEMS.map((item) => (
            <Card
              key={item.key}
              className="flex-row items-center gap-3"
              testID={`plan-item-${item.key}`}
            >
              <SFSymbol
                name={item.icon}
                color={colors.primary}
                fallback={<Text className="text-2xl">🐾</Text>}
              />
              <View className="flex-1">
                <Text className="font-bold text-foreground">{t(`plan.item.${item.key}.title`)}</Text>
                <Text className="mt-1 text-sm text-muted-foreground">
                  {t(`plan.item.${item.key}.body`, { name })}
                </Text>
              </View>
            </Card>
          ))}
        </View>
      </ScrollView>

      {/* Fora do ScrollView de propósito: é o gesto único desta tela, e ele não pode depender de o
          tutor rolar até o fim. `lg` é o tamanho que `padroes-de-tela.md` §5 reserva pra isso. */}
      <View className="px-6 pb-2 pt-3">
        <Button
          testID="plan-continue"
          size="lg"
          title={t('plan.cta')}
          onPress={() => router.replace('/')}
        />
      </View>
    </Screen>
  );
}
