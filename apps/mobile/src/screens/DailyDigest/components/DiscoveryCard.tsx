import { useTranslation } from 'react-i18next';

import { Card, Text } from '@/components/ui';

export interface DiscoveryCardProps {
  /** Curiosidade já resolvida (bundle i18n local) — o card não busca nada. */
  discovery: string;
  testID?: string;
}

/**
 * "Descoberta do dia" (spec-11 §6) — o conteúdo de vínculo que preenche o palco sem inventar
 * dever. Fato + afeto, zero cobrança: uma curiosidade que termina em "e você fez isso hoje?"
 * seria cobrança disfarçada, que é o que a ADR 0007 proíbe.
 *
 * SEM mascote, de propósito: o palco já tem o bond card, e dois Ninos na mesma tela é
 * intensidade, não presença (§10 e pack §3.1).
 */
export function DiscoveryCard({
  discovery,
  testID = 'daily-digest-discovery',
}: DiscoveryCardProps) {
  const { t } = useTranslation();

  return (
    <Card testID={testID} className="gap-2">
      <Text className="text-xs text-ink-soft">{t('dailyDigest.discovery.caption')}</Text>
      <Text className="text-sm" numberOfLines={3} testID={`${testID}-body`}>
        {discovery}
      </Text>
    </Card>
  );
}
