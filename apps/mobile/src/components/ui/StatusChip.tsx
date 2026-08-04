import { View } from 'react-native';

import { cn } from '@/lib/cn';

import { Text } from './Text';

/**
 * Os quatro estados da carteira: os três do contrato `immunizationStatusSchema`
 * (`@nino/shared`) mais o `not_registered` que a carteira de vacinas core usa para
 * "esta vacina existe no calendário e ainda não tem registro".
 */
export type StatusChipStatus = 'up_to_date' | 'due_soon' | 'overdue' | 'not_registered';

interface Tone {
  container: string;
  label: string;
  /** Classe de fundo do ponto semântico, ou `null` quando o próprio fundo já é o sinal. */
  dot: string | null;
}

// Zero token de cor novo (`padroes-de-tela.md` §7). O ponto de 6pt é o da spec-12 §3.
//
// `overdue` é a única linha que precisa de justificativa, e ela está escrita na §7: o vermelho
// entra como SINAL (o ponto `destructive`) e nunca como TEXTO — `destructive` (#D9695A) mede
// 3,4:1 sobre `card` e reprovaria o AA de 4,5:1 exigido para texto normal. O rótulo fica
// `foreground` sobre `muted` (9,6:1) e ganha o peso semibold para carregar a urgência que a cor
// não pode carregar. Um `destructive-ink` escuro resolveria melhor e é decisão de PALETA, que
// não se toma dentro de uma PR de composição.
//
// `up_to_date` usa `success` no ponto, e não `confirm` (mesmo hex): `confirm` é AÇÃO (superfície
// de botão), `success` é ESTADO (`hierarquia-de-botoes.md` §1). Trocar um pelo outro não muda um
// pixel hoje e quebra a divergência do dia em que o botão precisar escurecer por acessibilidade.
const TONES: Record<StatusChipStatus, Tone> = {
  up_to_date: { container: 'bg-mint-soft', label: 'text-sage-ink', dot: 'bg-success' },
  due_soon: { container: 'bg-accent', label: 'text-foreground', dot: null },
  overdue: { container: 'bg-muted', label: 'font-semibold text-foreground', dot: 'bg-destructive' },
  not_registered: { container: 'bg-muted', label: 'text-ink-soft', dot: null },
};

export interface StatusChipProps {
  status: StatusChipStatus;
  /** Fato pet-cêntrico já resolvido pelo chamador ("V10 vence em 5 dias"). Nunca `t()` aqui. */
  label: string;
  testID?: string;
}

/**
 * O selo que deixa a Saúde responder "está tudo em dia?" **sem navegar** (spec-12 §1).
 *
 * ADR 0007 regra 2 — a saliência médica não tem teto, e mora AQUI (no chip e no card), nunca no
 * mascote. O status é fato objetivo dirigido ao PET ("a dose do Thor está esperando"), jamais
 * julgamento do tutor ("você esqueceu"): o componente não escreve copy nenhuma, recebe `label`
 * pronto — quem escreve a frase é a tela, e é lá que a regra de tom é cobrada.
 */
export function StatusChip({ status, label, testID }: StatusChipProps) {
  const tone = TONES[status];

  return (
    <View
      testID={testID}
      className={cn('flex-row items-center gap-2 self-start rounded-full px-3 py-1', tone.container)}
    >
      {tone.dot ? (
        // Decorativo para o VoiceOver (spec-12 §6): a informação já está no rótulo ao lado.
        <View
          testID={testID ? `${testID}-dot` : undefined}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className={cn('h-[6px] w-[6px] rounded-full', tone.dot)}
        />
      ) : null}
      <Text className={cn('text-xs', tone.label)}>{label}</Text>
    </View>
  );
}
