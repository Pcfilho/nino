import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useBilling } from '@/billing/BillingProvider';
import { Banner, Button, Card, EmptyState, ListItem, Loading, Screen, Text } from '@/components/ui';
import { usePetProfile } from '@/hooks/queries/usePetProfile';
import { useWeights } from '@/hooks/queries/useWeights';
import { trackWithSession } from '@/lib/analytics';
import { PetIdentityCard } from '@/screens/PetProfile/components/PetIdentityCard';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

const openForm = () => router.push('/pet-profile-form');

const openPaywall = () => router.push({ pathname: '/paywall', params: { source: 'pet_profile' } });

export function PetProfileScreen() {
  const { t } = useTranslation();
  const profile = usePetProfile();
  const weights = useWeights(profile.data?.id ?? '');
  const { isPro } = useBilling();
  const newCartoonAction = useSheetReturnStore((state) => state.newCartoonAction);
  const consumeNewCartoonAction = useSheetReturnStore((state) => state.consumeNewCartoonAction);

  const petId = profile.data?.id;
  useFocusEffect(
    useCallback(() => {
      if (!newCartoonAction || !petId) return;
      consumeNewCartoonAction();
      trackWithSession('new_cartoon_confirmed', {
        source: 'pet_profile',
        tag_count: newCartoonAction.tags.length,
      });
      router.push({ pathname: '/capture', params: { petId } });
    }, [consumeNewCartoonAction, newCartoonAction, petId])
  );

  if (profile.isLoading) {
    return (
      <Screen testID="pet-profile-screen" scrollTestID="pet-profile-scroll">
        <Loading testID="pet-profile-loading" />
      </Screen>
    );
  }

  return (
    <Screen testID="pet-profile-screen" scrollTestID="pet-profile-scroll">
      <Text className="text-muted-foreground">{t('petProfile.subtitle')}</Text>

      {profile.error ? (
        <Banner tone="error" testID="pet-profile-error" message={t('petProfile.error')} />
      ) : null}

      {!profile.data ? (
        <EmptyState
          testID="pet-profile-empty"
          title={t('petProfile.emptyTitle')}
          body={t('petProfile.empty')}
          ctaLabel={t('petProfile.create')}
          onPressCta={openForm}
        />
      ) : (
        <View className="gap-5" testID="pet-profile-view">
          <PetIdentityCard
            pet={profile.data}
            latestWeightKg={weights.data?.at(-1)?.weightKg ?? null}
          />
          <Button
            testID="pet-profile-share-cards"
            title={t('petProfile.shareCards')}
            onPress={() =>
              router.push({ pathname: '/pet-share', params: { petId: profile.data!.id } })
            }
          />

          <Card className="p-0 py-1">
            <ListItem
              testID="pet-profile-new-cartoon"
              icon="sparkles"
              title={t('petProfile.newCartoon.cta')}
              onPress={() => {
                trackWithSession('new_cartoon_cta_tapped', { source: 'pet_profile' });
                router.push({ pathname: '/new-cartoon', params: { petName: profile.data!.name } });
              }}
            />
            <RowDivider />
            <ListItem
              testID="pet-profile-health-export"
              icon="square.and.arrow.up"
              title={t('petHealthExport.title')}
              onPress={() =>
                router.push({ pathname: '/pet-health-export', params: { petId: profile.data!.id } })
              }
            />
            <RowDivider />
            <ListItem
              testID="pet-profile-edit"
              icon="pencil"
              title={t('petProfile.edit')}
              onPress={openForm}
            />
          </Card>

          <Card className="p-0 py-1">

            <ListItem
              testID="pet-profile-pro"
              icon="crown"
              title={t('petProfile.pro.title')}
              subtitle={isPro ? t('petProfile.pro.active') : t('petProfile.pro.invite')}
              onPress={isPro ? undefined : openPaywall}
            />
            <RowDivider />
            <ListItem
              testID="pet-profile-settings"
              icon="gearshape"
              title={t('petProfile.settings')}
              onPress={() => router.push('/settings')}
            />
          </Card>
        </View>
      )}
    </Screen>
  );
}

function RowDivider() {
  return <View className="mx-4 h-px bg-border" />;
}
