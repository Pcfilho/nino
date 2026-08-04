import { Image } from 'expo-image';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import {
  Button,
  Card,
  NinoGuide,
  NINO_GUIDE_STAGE_MASCOT_SIZE,
  SFSymbol,
  Text,
  type SFSymbolName,
} from '@/components/ui';
import { BLOB_PATHS } from '@/constants/blobPaths';
import { colors } from '@/constants/tokens';
import { useReduceMotion } from '@/hooks/useReduceMotion';

interface ProofStepProps {
  onNext: () => void;
}

/**
 * Um par antes→depois da vitrine: a foto real que o tutor mandou e o cartoon que o Nino
 * devolveu para ela.
 */
export interface ProofPair {
  id: string;
  before: number;
  after: number;
}

/**
 * ⚠️ LEI DA VITRINE (spec-06 §9.2 / ADR 0002) — LEIA ANTES DE PREENCHER.
 *
 * Os exemplos são **resultados médios reais, nunca cherry-pick, e pelo menos um é de um
 * vira-lata sem beleza de catálogo**.
 *
 * O motivo não é modéstia: esta vitrine calibra a expectativa contra a qual o reveal do pet
 * DELE será julgado. Um mural com os cinco melhores resultados de mil gerações transforma um
 * cartoon bom num cartoon decepcionante — e promessa quebrada é exatamente o erro que matou os
 * cards de arquétipo (#300). O vira-lata é obrigatório porque um mural só de raças puras e
 * fotogênicas é cherry-pick por outro caminho: o pet mediano brasileiro precisa se ver aqui.
 *
 * Está vazio, e a trava é MATÉRIA-PRIMA, não custo (o crédito de geração foi recarregado, comentário
 * do Paulo na #337): a lei exige pares de pets REAIS, e o repo não tem nenhuma foto de tutor de
 * verdade (só `DEV_PET_DATA_URL`, um fixture). Gerar cartoon a partir de fixture produziria vitrine
 * de laboratório, que é cherry-pick por outro nome. Curar as fotos de origem é decisão do Paulo.
 *
 * **Esta constante é a COSTURA, e o vazio dela não é mais um buraco na tela** (#603): sem pares, a
 * tela mostra o `StyleProof`, que prova o TRAÇO com arte que já existe, em vez de quadros cinzas
 * fingindo cartoons. Preencher aqui liga a vitrine e apaga o `StyleProof` sem redesenho.
 *
 * Ao preencher, registre na issue a ORIGEM de cada par (qual job, por que é médio e não escolhido
 * a dedo) — é isso que o critério de aceite cobra. Ver spec-06 §12.1.
 */
export const PROOF_PAIRS: readonly ProofPair[] = [];

// --- Entrada -------------------------------------------------------------------------------------
// A prova entra com o MESMO tempo do CTA do welcome (`CTA_ENTER_MS`), e isso é coreografia, não
// coincidência: o welcome sai por uma transição de ~220ms e sem entrada aqui a troca de passo é um
// corte seco no meio de uma tela que estava toda em movimento. Duplicar o número em vez de importar
// mantém os dois passos independentes — quem afinar um vem ler o outro por este comentário.
const ENTER_MS = 320;
const ENTER_RISE = 12;

function useEntrance() {
  const reduceMotion = useReduceMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(1, { duration: ENTER_MS, easing: Easing.out(Easing.cubic) });
  }, [progress]);

  return useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: reduceMotion ? 0 : (1 - progress.value) * ENTER_RISE }],
  }));
}

// --- A vitrine (quando existirem pares reais) ----------------------------------------------------

// `source` é OBRIGATÓRIO de propósito (#603): o quadro sem imagem era o defeito — quatro molduras
// cinzas com ícone de foto quebrada sob um texto que prometia cartoons prontos, na tela anterior ao
// pedido da foto. Sem o caminho opcional, não existe mais como renderizar moldura vazia.
function ProofFrame({ label, source }: { label: string; source: number }) {
  return (
    <View className="flex-1">
      <View className="aspect-square w-full overflow-hidden rounded-card border border-border bg-card">
        <Image source={source} style={{ width: '100%', height: '100%' }} contentFit="cover" />
      </View>
      <Text role="caption" className="mt-2 text-center">
        {label}
      </Text>
    </View>
  );
}

/**
 * A vitrine antes→depois da spec-06 §9.2. Recebe os pares por prop (e não lê `PROOF_PAIRS`) para
 * que a lei da vitrine seja testável com material de teste sem afrouxar a constante que vai ao ar.
 */
export function ProofGallery({ pairs }: { pairs: readonly ProofPair[] }) {
  const { t } = useTranslation();

  return (
    <View className="flex-1 justify-center" testID="onboarding-proof-gallery">
      <Text role="title" className="text-center">
        {t('onboarding.proof.title')}
      </Text>
      <Text role="body" className="mt-2 text-center text-ink-soft">
        {t('onboarding.proof.body')}
      </Text>
      <View className="mt-5 gap-5">
        {pairs.map((pair, index) => (
          <View
            key={pair.id}
            className="flex-row items-center gap-3"
            testID={`onboarding-proof-pair-${index}`}
          >
            <ProofFrame label={t('onboarding.proof.before')} source={pair.before} />
            {/* A seta é o ÚNICO sinal não-textual de direção (antes → depois): sem fallback ela
                some fora do iOS e a tela vira dois quadros soltos. */}
            <SFSymbol
              name="arrow.right"
              size={18}
              color={colors['ink-soft']}
              fallback={<Text className="text-base text-ink-soft">→</Text>}
            />
            <ProofFrame label={t('onboarding.proof.after')} source={pair.after} />
          </View>
        ))}
      </View>
    </View>
  );
}

// --- A prova de traço (enquanto não existirem pares) ---------------------------------------------

/** Topo do quadro do blob, medido do topo da caixa do mascote do `stage`. */
export const PROOF_BLOB_TOP = 30;
/**
 * Fração da caixa do PNG até a ponta da orelha do Nino — a arte tem padding transparente e
 * `contentFit="contain"` o preserva, então "o mascote começa no topo da caixa" é falso. É o número
 * que transforma "romper a borda do blob" (direction §3.2 / spec-06 §8) em conta verificável.
 */
export const MASCOT_INK_TOP_RATIO = 0.12;
/** Menor y do contorno de `blob-a` no viewBox 0-100 (`M 50 4`). */
export const BLOB_A_TOP_RATIO = 0.04;
/** Maior y do contorno de `blob-a` no viewBox 0-100 — é ele, e não a caixa, que fecha a forma. */
export const BLOB_A_BOTTOM_RATIO = 0.85;
/**
 * Derivado, não escolhido: o tamanho é o que faz o contorno terminar DENTRO da caixa do mascote,
 * porque logo abaixo dela começa o balão (ver `ProofStyleStage`). Um literal aqui sobreviveria a
 * uma mudança de `PROOF_BLOB_TOP` ou do tamanho do `stage` e levaria o pêssego para trás da
 * hairline sem ninguém decidir isso.
 */
export const PROOF_BLOB_SIZE = Math.floor(
  (NINO_GUIDE_STAGE_MASCOT_SIZE - PROOF_BLOB_TOP) / BLOB_A_BOTTOM_RATIO
);

/**
 * O palco do traço: `blob-a` pêssego atrás, o Nino do `NinoGuide` na frente ROMPENDO a borda dele.
 * Padrão B da direção (`direction-aconchego-v2.md` §3.2, "blob que o sujeito rompe").
 *
 * **O blob termina DENTRO da caixa do mascote, e isso é medida, não enquadramento:** abaixo dela
 * começa o balão, e quem faz o balão existir é a hairline, que vale ~5.4 de ΔE sobre papel e some
 * sobre pêssego (a mesma conta que produziu o platô frio do `WelcomeStage`). Blob atrás de balão
 * apagaria a borda em silêncio — nenhum teste de render enxerga "a borda sumiu". Cerca aritmética
 * em `ProofStep.test.tsx`.
 *
 * O blob é posicionado por `left: '50%'` + margem negativa e não por `items-center` do pai: centrar
 * filho ABSOLUTO depende de o alinhamento do pai alcançá-lo, e essa premissa já falhou uma vez na
 * tela vizinha (#604, âncoras dos blobs do welcome).
 */
function ProofStyleStage({ message }: { message: string }) {
  return (
    <View className="w-full items-center">
      <View
        testID="onboarding-proof-blob"
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          position: 'absolute',
          top: PROOF_BLOB_TOP,
          left: '50%',
          marginLeft: -PROOF_BLOB_SIZE / 2,
        }}
      >
        <Svg
          width={PROOF_BLOB_SIZE}
          height={PROOF_BLOB_SIZE}
          viewBox="0 0 100 100"
          style={{ opacity: 0.32 }}
        >
          <Path d={BLOB_PATHS.a} fill={colors['brand-peach']} />
        </Svg>
      </View>
      {/* `desenhando` e não `happy`: a pose é o argumento da tela. O Nino aparece com o lápis, que é
          a imagem mais honesta que temos do que ele faz com a foto (pose do ciclo de espera,
          #317/#318, mesma âncora de corpo das outras). */}
      <NinoGuide
        testID="onboarding-proof-guide"
        variant="stage"
        expression="desenhando"
        message={message}
      />
    </View>
  );
}

// A régua de densidade do adendo (`docs/design/tools/density-check.py`) mede quatro coisas em fração
// da ALTURA DA TELA: ocupação ≥25%, maior vão interno ≤12%, cauda ≤18%, topo ≤12%. Três vãos, e não
// um `justify-between`: a mesma folga concentrada num vão só daria ~29% e reprovaria — que é o
// defeito que a régua nasceu para pegar (tela com ocupação saudável e um buraco no meio).
//
// **Os pesos sozinhos não bastavam, e o número aqui era calculado em vez de medido.** A primeira
// versão deste bloco afirmava "~11% num 393×852"; medido no simulador (402×874, gate de 2026-07-29)
// o maior vão deu **12,7%** — reprovando. A causa não é a distribuição, é a QUANTIDADE: o conteúdo
// somava ~422pt numa tela de 874, deixando ~308pt de folga para os três vãos repartirem, e um terço
// de 308 estoura o teto de 105pt sozinho.
//
// Achatar os pesos para 1:1:1 conserta o D2 e QUEBRA o D4 — o vão de topo cresce junto e o topo morto
// vai a ~14%. Os dois tetos são a mesma folga puxada para lados opostos, então o único conserto que
// serve aos dois é **reduzir a folga**, dando corpo ao conteúdo (o `Card` das três linhas abaixo).
// É por isso que a correção do #603 mora no bloco das etapas e não nestas constantes.
// O peso do topo é MAIOR que o dos vãos internos, e isso é a régua sendo lida, não gosto: o vão de
// topo é contado pelo D4 (teto 12%) e os dois internos pelo D2 (teto 12%), mas os dois medem folgas
// diferentes. Medido no simulador com `density-check.py`, o topo sobrava — 3,5% contra 12% de teto —
// enquanto o maior vão interno estourava. Engordar o topo é o que encolhe os internos sem custo:
// a folga sai de onde tem teto sobrando e some de onde não tem.
export const TOP_SPACER_FLEX = 1.1;
export const STAGE_SPACER_FLEX = 1;
export const STEPS_SPACER_FLEX = 1;

/**
 * O estado da vitrine SEM pares (#603) — desenhado, não um buraco.
 *
 * A tela tem uma tarefa (spec-06 §9.2): fazer o tutor acreditar que o resultado vale a foto. Sem
 * pares reais, o que ainda pode ser dito com honestidade é o **traço**: a arte do próprio Nino sai
 * do mesmo style-anchor "estilo Nino" que o pipeline usa no cartoon do pet
 * (`apps/api/src/modules/generation/pipeline/styleref.ts`), então mostrá-lo não é vitrine falsa —
 * é a única amostra de estilo que o app pode exibir sem inventar um resultado de cliente.
 *
 * O que ela NÃO faz: fingir que existem cartoons de outros pets. A nota diz isso em uma linha, em
 * vez de o silêncio deixar quatro molduras vazias fazerem a afirmação.
 *
 * A fala vai no BALÃO e não em título solto: esta tela EXPLICA, e o §1 do `nino-guide.md` manda que
 * tela com fala use o `NinoGuide` (mascote nu + parágrafo centrado é o "mascote-selo" que a cerca
 * `check-nino-mascot-imports.js` existe para pegar — ela pegou este arquivo na primeira versão).
 */
function StyleProof() {
  const { t } = useTranslation();
  // Chaves LITERAIS dentro do `t()`: a cerca `check-i18n-keys.js` lê a chamada, então chave montada
  // em variável passa por ela sem ser conferida, que é o buraco que ela existe para fechar.
  // As três linhas são fato verificável, não promessa: a foto é escolhida pelo tutor, o cartoon sai
  // do pipeline, e compartilhar/salvar são livres sem conta (spec-06 §9.4 / #340).
  const steps: readonly { icon: SFSymbolName; label: string }[] = [
    { icon: 'photo.on.rectangle', label: t('onboarding.proof.style.step1') },
    { icon: 'paintbrush.pointed.fill', label: t('onboarding.proof.style.step2') },
    { icon: 'square.and.arrow.up', label: t('onboarding.proof.style.step3') },
  ];

  return (
    <View className="flex-1 items-center" testID="onboarding-proof-style">
      <View style={{ flex: TOP_SPACER_FLEX }} />
      <ProofStyleStage message={t('onboarding.proof.style.speech')} />
      <View style={{ flex: STAGE_SPACER_FLEX }} />
      {/* As três linhas moram num `Card`, e isso resolve DUAS coisas de uma vez (#603, gate de
          2026-07-29). Desenho: soltas sobre o papel elas flutuavam — três textos com discos, sem
          borda que dissesse onde o bloco começa. Densidade: o card acrescenta corpo, e é essa folga
          a menos que ajuda a trazer o maior vão interno para dentro do teto de 12%.

          A superfície é `bg-card` (o branco padrão do app), e a inversão importa: a primeira versão
          deste bloco pintou o CARD de `muted` e deixou os discos brancos. Medido no simulador, virou
          uma laje cinza chapada brigando com o gradiente quente, e os discos brancos sumiram dentro
          dela. Branco sobre papel com hairline é a matéria que o resto do app já usa; quem muda de
          tom é o DISCO, que vai para `muted` e volta a ter recorte. */}
      <Card className="w-full gap-3">
        {steps.map(({ icon, label }) => (
          <View key={icon} className="flex-row items-center gap-3">
            {/* Disco, e não o ícone solto: é o que dá presença às três linhas sem gastar o laranja,
                que nesta tela pertence ao único CTA (`hierarquia-de-botoes.md`). Ele também segura o
                alinhamento fora do iOS, onde o `SymbolView` não renderiza nada. */}
            <View className="h-10 w-10 items-center justify-center rounded-full bg-muted">
              <SFSymbol name={icon} size={17} color={colors['ink-soft']} />
            </View>
            <Text role="body" className="flex-1">
              {label}
            </Text>
          </View>
        ))}
      </Card>
      <View style={{ flex: STEPS_SPACER_FLEX }} />
      <Text role="caption" className="text-center" testID="onboarding-proof-style-note">
        {t('onboarding.proof.style.note')}
      </Text>
    </View>
  );
}

/**
 * Tela de prova (spec-06 §9.2) — a segunda e última tela antes do valor.
 *
 * Existe porque pedir a câmera de primeira assusta: a prova troca o PEDIDO pela DEMONSTRAÇÃO. Os
 * pares reais são lacuna declarada da spec-06 §12.1; enquanto ela estiver aberta, quem entra em cena
 * é o `StyleProof`, e a copy que promete cartoons prontos (`onboarding.proof.title`/`body`) só
 * existe DENTRO da vitrine. Cerca em `ProofStep.test.tsx`.
 */
export function ProofStep({ onNext }: ProofStepProps) {
  const { t } = useTranslation();
  const entrance = useEntrance();

  return (
    <Animated.View className="flex-1 gap-5" style={entrance} testID="onboarding-proof-step">
      {PROOF_PAIRS.length > 0 ? <ProofGallery pairs={PROOF_PAIRS} /> : <StyleProof />}
      <Button
        testID="onboarding-proof-cta"
        variant="primary-gradient"
        title={t('onboarding.proof.cta')}
        onPress={onNext}
      />
    </Animated.View>
  );
}
