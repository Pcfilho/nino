import type { DailyDigestItem } from '@nino/shared';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Card, SFSymbol, StatusChip, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { petVoiceKey } from '@/lib/petVoice';
import { isDoseLate } from '@/screens/NinoEvolution/hooks/bondFace';

export type MedicationDigestItem = Extract<DailyDigestItem, { kind: 'medication' }>;

function timeLabel(iso: string): string {
  const at = new Date(iso);
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

export interface DigestMedicationCardProps {
  item: MedicationDigestItem;
  petVoiceEnabled: boolean;
  /** Só ESTE item roda; confirmar um não pode deixar os outros girando. */
  confirming: boolean;
  onConfirm: () => void;
  now?: Date;
}

/**
 * O item que se completa em UM TOQUE, sem navegar — a regra dura do brief para a Hoje. O botão
 * de confirmar mora aqui dentro, ao lado do fato, e não numa tela empurrada: navegar para
 * confirmar é o que transforma "cuidei" em "tarefa administrativa".
 *
 * `variant="confirm"` (teal) e nunca `primary`: registrar cuidado feito tem cor própria
 * (`hierarquia-de-botoes.md` §5), e é por isso que esta tela inteira não renderiza nenhum
 * botão laranja.
 */
export function DigestMedicationCard({
  item,
  petVoiceEnabled,
  confirming,
  onConfirm,
  now = new Date(),
}: DigestMedicationCardProps) {
  const { t } = useTranslation();
  const late = isDoseLate(item.scheduledAt, now);

  return (
    <Card className="gap-3" testID={`daily-digest-item-${item.kind}`}>
      <View className="flex-row items-center gap-3">
        <View className="h-[46px] w-[46px] items-center justify-center rounded-full bg-muted">
          <SFSymbol name="pills.fill" size={22} color={colors['ink-soft']} />
        </View>
        <View className="flex-1 gap-1">
          <Text className="text-xs text-ink-soft">
            {t(petVoiceKey('dailyDigest.item.medication.title', petVoiceEnabled))}
          </Text>
          <Text role="heading" numberOfLines={1}>
            {item.medicationName}
          </Text>
          <Text className="text-sm text-ink-soft">
            {t('dailyDigest.item.medication.schedule', {
              dosage: item.dosage,
              time: timeLabel(item.scheduledAt),
            })}
          </Text>
        </View>
      </View>
      {late ? (
        // ADR 0007 regra 2: a saliência médica não tem teto e mora AQUI, no item. O rótulo é
        // fato dirigido ao pet ("esperando desde as 18:00"), nunca julgamento do tutor.
        <StatusChip
          status="overdue"
          testID={`daily-digest-late-${item.medicationId}`}
          label={t('dailyDigest.item.medication.lateChip', { time: timeLabel(item.scheduledAt) })}
        />
      ) : null}
      <Button
        variant="confirm"
        testID={`daily-digest-complete-${item.medicationId}`}
        title={t('dailyDigest.completeItem')}
        loading={confirming}
        onPress={onConfirm}
      />
    </Card>
  );
}
