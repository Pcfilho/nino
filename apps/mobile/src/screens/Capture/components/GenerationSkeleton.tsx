import type { NinoPose } from '@nino/shared';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { NinoGuide, Skeleton } from '@/components/ui';

const MESSAGE_INTERVAL_MS = 2200;

// #568: ciclo de loading da spec 13 (#317/#318) — a arte existia (`NinoMascot.tsx:45-47`) desde o
// PR #328, mas nenhum componente a consumia. Deliberadamente NÃO ganha um `setInterval` próprio:
// anda amarrado ao MESMO tick que já roda a rotação de mensagens (`messageIndex` abaixo), então o
// único timer do arquivo continua sendo o único a limpar — dois intervals desincronizados aqui
// seriam dois lugares pra vazar um, e o comentário do #345 já explica por que a mensagem não pode
// ganhar um mecanismo de tempo paralelo.
const POSE_CYCLE: NinoPose[] = ['pensando', 'desenhando', 'pintando'];

// Opacidade do retrato esmaecido dentro do quadro (decisão do Paulo, #568 — "a foto que o tutor
// acabou de tirar, esmaecida"). 0.4 não é um valor novo: é o mesmo piso que `SingleReveal.tsx`
// (`RatingSticker`, `dimmed ? 0.4 : 1`) já usa neste mesmo fluxo de captura pra "presente mas em
// segundo plano" — reaproveitado aqui em vez de inventar um segundo valor de esmaecimento.
const PHOTO_FADED_OPACITY = 0.4;

interface GenerationSkeletonProps {
  /**
   * Nome do pet quando já existe (geração subsequente). Ausente/vazio no funil de primeira
   * geração — aí a espera usa a fala sem nome.
   */
  petName?: string;
  /**
   * A MESMA foto que foi pro pipeline (`useGeneration().photo`) — sem custo de rede, já está em
   * memória. `null`/ausente no único caso real em que ela não existe mais nesta sessão: um job
   * RETOMADO (#339, app reaberto no meio da geração), que nunca passou pela mutation que a guarda.
   * Aí o quadro cai no fallback abaixo em vez de tentar um `<Image>` sem fonte.
   */
  photoDataUrl?: string | null;
}

/**
 * A espera (spec 13): o anfitrião TRABALHANDO, não um brilho.
 *
 * Composição da spec 13 §3, de cima pra baixo: `NinoGuide` de palco em CICLO (pose e fala trocam
 * juntas, no mesmo tick) e, abaixo, a foto do tutor ocupando o resto até a base. A foto não está
 * ali para preencher espaço — ela é o "antes" que faz o corte para o reveal virar comparação, e é
 * a prova honesta de qual imagem está sendo desenhada agora.
 *
 * O ciclo é dirigido DAQUI, de fora do `NinoGuide`: o canon documenta `steps`/`stepIndex` como
 * capacidade do componente, mas eles não existem no código (**#591**), e inventá-los aqui seria
 * mudar um componente do DS a partir de uma tela. Enquanto a issue não fecha, esta tela troca
 * `expression` e `message` no mesmo `setState` — o que se perde é o crossfade de 400ms, não a
 * informação de progresso.
 *
 * #345: a fala do passo 1 é a única do ciclo que conhece o pet pelo nome, e no funil de primeira
 * geração o nome AINDA NÃO EXISTE (é coletado depois do reveal — decisão do grill de onboarding:
 * durante a geração só interação interrompível sem perda, nunca teclado). Em geração subsequente,
 * com pet já nomeado, o nome existe. Por isso são duas falas escolhidas automaticamente, nunca uma
 * substituindo a outra — e a espera jamais renderiza `{{nome}}` cru ou frase truncada.
 */
export function GenerationSkeleton({ petName, photoDataUrl }: GenerationSkeletonProps) {
  const { t } = useTranslation();
  const name = petName?.trim() ?? '';
  const firstMessage = name
    ? t('capture.generating.step1Named', { nome: name })
    : t('capture.generating.step1');
  const messages = [
    firstMessage,
    ...(t('capture.generating.steps', { returnObjects: true }) as string[]),
  ];
  const [messageIndex, setMessageIndex] = useState(0);
  const pose = POSE_CYCLE[messageIndex % POSE_CYCLE.length];

  useEffect(() => {
    const interval = setInterval(() => {
      setMessageIndex((current) => (current + 1) % messages.length);
    }, MESSAGE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [messages.length]);

  return (
    <View className="mt-6 flex-1 items-center gap-5" testID="capture-generating">
      <NinoGuide
        testID="capture-generating-guide"
        variant="stage"
        expression={pose}
        message={messages[messageIndex]}
      />

      {photoDataUrl ? (
        // A foto real, esmaecida (decisão do Paulo, #568): o quadro deixa de ser abstrato e passa
        // a dizer "é a SUA foto que está sendo desenhada" — exatamente o que o pipeline faz neste
        // instante. Sem pulso aqui: pulsar a opacidade de uma foto de verdade lê como cintilação
        // (a foto "piscando"), não como progresso — o pulso fazia sentido sobre um retângulo vazio,
        // não sobre conteúdo reconhecível. O ciclo de poses acima já carrega o sinal de atividade.
        <View
          className="w-full flex-1 overflow-hidden rounded-card bg-muted"
          style={{ borderCurve: 'continuous' }}
          testID="capture-generating-frame"
        >
          <Image
            testID="capture-generating-photo"
            source={{ uri: photoDataUrl }}
            style={{ width: '100%', height: '100%', opacity: PHOTO_FADED_OPACITY }}
            contentFit="cover"
          />
        </View>
      ) : (
        // Fallback (#568): sem foto em memória (job retomado, #339) o quadro NÃO pode virar um
        // `<Image>` sem fonte nem sumir — volta ao retângulo suave de antes.
        //
        // O retângulo agora é o `Skeleton` do DS (`padroes-de-tela.md` §7), e não um shimmer
        // próprio: os números eram os MESMOS (pulso 0,5 → 0,85 em 900ms, ida e volta), e o que se
        // ganha na troca é o Reduce Motion — a versão à mão pulsava para sempre, inclusive para
        // quem pediu ao sistema para parar de animar.
        <Skeleton testID="capture-generating-frame" className="w-full flex-1" />
      )}
    </View>
  );
}
