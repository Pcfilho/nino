import type { DailyDigestItem } from '@nino/shared';
import { useTranslation } from 'react-i18next';

import { Card, ListItem, StatusChip } from '@/components/ui';
import { petVoiceKey } from '@/lib/petVoice';

export type RecordDigestItem = Extract<DailyDigestItem, { kind: 'immunization' | 'weight' }>;

/**
 * `Intl` não entra aqui: o Hermes deste app não garante `Intl.DateTimeFormat` completo em toda
 * plataforma, e uma data que renderiza diferente em Android e iOS é o tipo de divergência que só
 * aparece no gate visual. Dois idiomas, duas ordens, sem dependência.
 */
function shortDate(date: string, language: string): string {
  const [, month, day] = date.split('-');
  return language.startsWith('pt') ? `${day}/${month}` : `${month}/${day}`;
}

export interface DigestRecordRowProps {
  item: RecordDigestItem;
  petVoiceEnabled: boolean;
  onPress: () => void;
}

/**
 * O item que NÃO se completa aqui: vacina e pesagem exigem um registro (lote, dose, número na
 * balança) que a Hoje não tem como coletar em um toque, então a linha é um atalho honesto para a
 * superfície dona — a linha INTEIRA é o alvo, sem pílula interna (`hierarquia-de-botoes.md` §3).
 */
export function DigestRecordRow({ item, petVoiceEnabled, onPress }: DigestRecordRowProps) {
  const { t, i18n } = useTranslation();

  if (item.kind === 'weight') {
    return (
      <Card className="p-0" testID={`daily-digest-item-${item.kind}`}>
        <ListItem
          testID={`daily-digest-open-${item.kind}`}
          icon="scalemass"
          title={t(petVoiceKey('dailyDigest.item.weight.title', petVoiceEnabled))}
          subtitle={t(petVoiceKey('dailyDigest.item.weight.body', petVoiceEnabled))}
          onPress={onPress}
        />
      </Card>
    );
  }

  return (
    <Card className="p-0" testID={`daily-digest-item-${item.kind}`}>
      <ListItem
        testID={`daily-digest-open-${item.kind}`}
        icon="syringe"
        title={item.name}
        subtitle={t('dailyDigest.item.immunization.due', {
          date: shortDate(item.nextDueAt, i18n.language),
        })}
        // ADR 0007 regra 2: o vermelho do `overdue` é SINAL no chip, não julgamento — e o teto
        // de saliência é o da gravidade, nunca o do humor do mascote.
        status={
          <StatusChip
            status={item.status}
            testID={`daily-digest-status-${item.immunizationId}`}
            label={t(`dailyDigest.item.immunization.chip.${item.status}`)}
          />
        }
        onPress={onPress}
      />
    </Card>
  );
}
