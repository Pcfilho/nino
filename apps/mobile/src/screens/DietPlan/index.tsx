import { dailyPortion } from '@nino/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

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
import { useDeleteDiet, useDiets } from '@/hooks/queries/useDiets';
import { usePetProfileById } from '@/hooks/queries/usePetProfile';

// #404 (regra 1): a lista NÃO hospeda mais o formulário — ele é a rota `/diet-plan`, empurrada no
// stack da tab Saúde. `id` ausente = novo plano; presente = editar aquele. A segunda metade da
// semente do formulário (o interruptor de lembretes, que vem do disco) também NÃO viaja por param:
// a rota a lê pela query `useDietReminderFlag`, como lê o plano pelo cache da lista.
const openForm = (petId: string, id?: string) =>
  router.push({ pathname: '/diet-plan', params: id ? { petId, id } : { petId } });

export function DietPlanScreen() {
  const { t } = useTranslation();
  const { petId = '' } = useLocalSearchParams<{ petId?: string }>();
  const profile = usePetProfileById(petId);
  const diets = useDiets(petId);
  const remove = useDeleteDiet(petId);
  const error = diets.error ?? remove.error;

  return (
    <Screen variant="list" testID="diet-plan-screen" scrollTestID="diet-plan-scroll">
      {/* #373: header saiu daqui — agora é declarado em `(tabs)/(health)/_layout.tsx` (regra
          derivada 3, docs/design/navegacao.md §2.1: headerShown é do _layout, nunca da tela). */}
      <Text className="text-muted-foreground">{t('diets.subtitle')}</Text>
      {diets.isLoading ? <Loading testID="diet-plan-loading" /> : null}
      {error ? <Banner tone="error" testID="diet-plan-error" message={t('diets.error')} /> : null}

      {diets.data?.length ? (
        <Button testID="diet-add" title={t('diets.add')} onPress={() => openForm(petId)} />
      ) : null}
      {!diets.data?.length ? (
        <EmptyState
          testID="diet-empty"
          title={t('diets.emptyTitle', { name: profile.data?.name ?? t('common.petFallbackName') })}
          body={t('diets.emptyBody')}
          portraitUrl={profile.data?.avatarUri}
          ctaLabel={t('diets.emptyCta')}
          onPressCta={() => openForm(petId)}
        />
      ) : null}
      {diets.data?.map((plan) => (
        <Card key={plan.id} className="gap-2 overflow-hidden p-0" testID={`diet-plan-${plan.id}`}>
          <ListItem
            testID={`diet-plan-row-${plan.id}`}
            title={plan.foodName}
            subtitle={`${t('diets.perMeal', { amount: plan.portionAmount, unit: t(`diets.units.${plan.portionUnit}`) })} · ${plan.times.join(' · ')}`}
            icon="fork.knife"
          />
          <View className="gap-2 px-4">
            <Text>
              {t('diets.perDay', {
                amount: dailyPortion(plan),
                unit: t(`diets.units.${plan.portionUnit}`),
                meals: plan.mealsPerDay,
              })}
            </Text>
            {plan.notes ? <Text>{plan.notes}</Text> : null}
            <Text className="text-xs text-muted-foreground">{t('diets.disclaimer')}</Text>
          </View>
          <View className="flex-row gap-2 px-4 pb-3">
            <Button className="flex-1" testID={`diet-edit-${plan.id}`} variant="secondary" icon="pencil" title={t('diets.edit')} onPress={() => openForm(petId, plan.id)} />
            <Button className="flex-1" testID={`diet-delete-${plan.id}`} variant="ghost" icon="trash" title={t('diets.delete')} onPress={() => void remove.mutateAsync(plan.id)} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}
