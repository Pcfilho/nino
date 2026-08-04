import {
  WEIGHT_BENCHMARK_VERSION,
  weightBenchmark,
  weightTrend,
} from '@nino/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import {
  Banner,
  Button,
  Card,
  EmptyState,
  ListItem,
  Loading,
  Screen,
  Text,
} from '@/components/ui';
import { useDeleteWeight, useWeights } from '@/hooks/queries/useWeights';
import { usePetProfileById } from '@/hooks/queries/usePetProfile';

// #232: `measuredAt` chegava cru em ISO ("2026-07-20") direto no texto da tela. Mesma primitiva
// já usada em PetHealthExport (`toLocaleDateString`) — só com `timeZone: 'UTC'` porque
// `measuredAt` é uma data pura (sem hora): sem isso, `toLocaleDateString` converte pro fuso
// local e pode empurrar a data pro dia anterior.
const formatMeasuredAt = (isoDate: string) =>
  new Date(isoDate).toLocaleDateString(undefined, { timeZone: 'UTC' });

// #404 (regra 1): a lista NÃO hospeda mais o formulário — ele é a rota `/weight-entry`, empurrada
// no stack da tab Saúde. `id` ausente = registrar; presente = editar aquele registro.
const openForm = (petId: string, id?: string) =>
  router.push({ pathname: '/weight-entry', params: id ? { petId, id } : { petId } });

export function WeightCurveScreen() {
  const { t } = useTranslation();
  const { petId = '' } = useLocalSearchParams<{ petId?: string }>();
  const profile = usePetProfileById(petId);
  const weights = useWeights(petId);
  const remove = useDeleteWeight(petId);

  const entries = useMemo(() => weights.data ?? [], [weights.data]);
  const latest = entries.at(-1);
  const trend = weightTrend(entries);
  const benchmark = profile.data?.sizeCategory
    ? weightBenchmark(profile.data.species, profile.data.sizeCategory)
    : null;
  const outside = latest
    ? Boolean(benchmark && (latest.weightKg < benchmark.minKg || latest.weightKg > benchmark.maxKg))
    : false;
  const maxWeight = useMemo(
    () => Math.max(benchmark?.maxKg ?? 0, ...entries.map((entry) => entry.weightKg), 1),
    [benchmark?.maxKg, entries]
  );

  const error = profile.error ?? weights.error ?? remove.error;

  return (
    <Screen variant="list" testID="weight-curve-screen" scrollTestID="weight-curve-scroll">
      {/* #373: header saiu daqui — agora é declarado em `(tabs)/(health)/_layout.tsx` (regra
          derivada 3, docs/design/navegacao.md §2.1: headerShown é do _layout, nunca da tela). */}
      <Text className="text-muted-foreground">{t('weights.subtitle')}</Text>

      {weights.isLoading || profile.isLoading ? <Loading testID="weight-curve-loading" /> : null}
      {error ? (
        <Banner tone="error" testID="weight-curve-error" message={t('weights.error')} />
      ) : null}

      {/* EmptyState no topo (achado da Frida no #266): o convite do Nino é o palco pequeno do
          Companheiro (spec-03 §2) — no fim da lista ele virava rodapé, fora da dobra. O CTA entrou
          com o #404 (regra 1): antes o form permanente logo abaixo ERA a ação, e agora a ação é
          empurrar a rota do formulário. */}
      {!entries.length ? (
        <EmptyState
          testID="weight-empty"
          title={t('weights.emptyTitle', { name: profile.data?.name ?? t('common.petFallbackName') })}
          body={t('weights.emptyBody')}
          portraitUrl={profile.data?.avatarUri}
          ctaLabel={t('weights.add')}
          onPressCta={() => openForm(petId)}
        />
      ) : (
        <Button testID="weight-add" title={t('weights.add')} onPress={() => openForm(petId)} />
      )}

      {entries.length ? (
        <>
          <Card className="gap-3" testID="weight-curve-chart">
            <Text role="heading">{t('weights.curve')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator accessibilityRole="summary" accessibilityLabel={t('weights.chartLabel', { count: entries.length })}>
              <View className="h-44 flex-row items-end gap-2" style={{ width: Math.max(280, entries.length * 64) }}>
                {benchmark ? (
                  <View
                    className="absolute inset-x-0 bg-secondary/30"
                    style={{
                      bottom: 24 + (benchmark.minKg / maxWeight) * 120,
                      height: ((benchmark.maxKg - benchmark.minKg) / maxWeight) * 120,
                    }}
                    accessibilityElementsHidden
                  />
                ) : null}
                {entries.map((entry) => (
                  <View
                    key={entry.id}
                    className="w-14 items-center justify-end gap-2"
                    accessible
                    accessibilityLabel={t('weights.pointLabel', { date: formatMeasuredAt(entry.measuredAt), weight: entry.weightKg })}
                  >
                    <Text className="text-xs">{entry.weightKg}</Text>
                    {/* `bg-primary` sólido aqui NÃO é botão: barra de gráfico, sem `onPress`
                        (exceção nomeada em `hierarquia-de-botoes.md` §3/§5). */}
                    <View className="w-8 rounded-t-card bg-primary" style={{ height: Math.max(8, (entry.weightKg / maxWeight) * 120) }} />
                    <Text className="text-xs text-muted-foreground">{entry.measuredAt.slice(5)}</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </Card>
          <Card className="gap-3" testID="weight-benchmark">
            <Text role="heading">{t('weights.benchmarkTitle')}</Text>
            {benchmark ? (
              <>
                <Text>{t('weights.benchmarkRange', benchmark)}</Text>
                {outside ? (
                  // Saliência médica sem teto, mas pêssego de ATENÇÃO e nunca `destructive`
                  // (ADR 0007 regra 2 + spec-02 §5): o fato é do pet e vem com uma ação
                  // ("converse com o veterinário"), jamais um julgamento do tutor.
                  <Banner
                    tone="attention"
                    testID="weight-outside-range"
                    message={t('weights.outsideRange')}
                  />
                ) : (
                  <Text className="text-muted-foreground">{t('weights.insideRange')}</Text>
                )}
              </>
            ) : (
              <Button testID="weight-set-profile-size" variant="secondary" title={t('weights.setProfileSize')} onPress={() => router.back()} />
            )}
            <Text>{t(`weights.trend.${trend}`)}</Text>
            <Text className="text-xs text-muted-foreground">{t('weights.benchmarkDisclaimer', { version: WEIGHT_BENCHMARK_VERSION })}</Text>
          </Card>
        </>
      ) : null}

      {entries.map((entry) => (
        <Card key={entry.id} className="gap-2 overflow-hidden p-0" testID={`weight-entry-${entry.id}`}>
          <ListItem
            testID={`weight-entry-row-${entry.id}`}
            title={t('weights.entrySummary', { weight: entry.weightKg, date: formatMeasuredAt(entry.measuredAt) })}
            subtitle={entry.notes ?? undefined}
            icon="scalemass.fill"
          />
          <View className="flex-row gap-2 px-4 pb-3">
            <Button className="flex-1" testID={`weight-edit-${entry.id}`} variant="secondary" icon="pencil" title={t('weights.edit')} onPress={() => openForm(petId, entry.id)} />
            <Button className="flex-1" testID={`weight-delete-${entry.id}`} variant="ghost" icon="trash" title={t('weights.delete')} onPress={() => void remove.mutateAsync(entry.id)} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}
