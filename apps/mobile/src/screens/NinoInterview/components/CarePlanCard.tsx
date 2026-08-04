import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Card, Text } from '@/components/ui';

import type { CarePlanItem, CarePlanItemId } from '../carePlan';

export interface CarePlanCardProps {
  item: CarePlanItem;
  /** Parâmetros globais (nome, faixa de peso, raça...). i18next ignora os que a chave não usa. */
  params: Record<string, string>;
  /** Abre o destino real do item. Sem ele (ou sem `actionKey`), o card é só leitura. */
  onAction?: (id: CarePlanItemId) => void;
}

/**
 * Item do plano de cuidado. Item degradado (`known: false`) NÃO vira pendência acusatória
 * (ADR 0007): mesma moldura, copy de convite, zero badge de "faltando".
 *
 * Quando o item tem `actionKey`, o card ganha uma porta pra tela onde a resposta vira ação. É a
 * manifestação exigida pelo §10.2 na forma que o app CONSEGUE cumprir — navegação que existe,
 * não lembrete prometido.
 */
export function CarePlanCard({ item, params, onAction }: CarePlanCardProps) {
  const { t } = useTranslation();
  const action = item.actionKey && onAction ? item.actionKey : null;
  return (
    <Card testID={`care-plan-${item.id}`}>
      <Text className="font-semibold text-foreground">{t(item.titleKey, params)}</Text>
      <View className="mt-2 gap-1">
        {item.bodyKeys.map((key) => (
          <Text key={key} className="text-sm text-ink-soft">
            {t(key, params)}
          </Text>
        ))}
      </View>
      {action ? (
        // `ghost` e não o link laranja que estava aqui: a nota N1 de `hierarquia-de-botoes.md` §5
        // tirou o laranja da terciária justamente por este caso — a tela do plano já tem um CTA
        // `primary` ("Ir pra casa do Bidu"), e um segundo texto laranja disputava com ele. De
        // quebra o alvo de toque sai de ~22pt para os 48pt do `md`.
        <View className="mt-3 self-start">
          <Button
            variant="ghost"
            testID={`care-plan-${item.id}-action`}
            onPress={() => onAction?.(item.id)}
            title={t(action, params)}
          />
        </View>
      ) : null}
    </Card>
  );
}
