import * as Sharing from 'expo-sharing';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { Banner, Card, ListItem, Loading, Screen, Text } from '@/components/ui';
import { usePetProfileById } from '@/hooks/queries/usePetProfile';
import { track } from '@/lib/analytics';
import type { ShareCardFormat } from '@/screens/Capture/components/ShareCard';
import { type PetShareTemplate, useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { isBirthdayOn } from './birthday';
import { PetShareCard } from './components';

export function PetShareScreen() {
  const { t } = useTranslation();
  const { petId = '' } = useLocalSearchParams<{ petId?: string }>();
  const pet = usePetProfileById(petId);
  const navigation = useNavigation();
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const screenTitle = t('petShare.title', { name: pet.data?.name ?? t('common.petFallbackName') });
  const petShareChoice = useSheetReturnStore((state) => state.petShareChoice);
  const consumePetShareChoiceAction = useSheetReturnStore((state) => state.consumePetShareChoiceAction);
  const refs = {
    identity: { stories: useRef<View>(null), feed: useRef<View>(null) },
    birthday: { stories: useRef<View>(null), feed: useRef<View>(null) },
  };

  useEffect(() => {
    navigation.setOptions({ title: screenTitle });
  }, [navigation, screenTitle]);

  useEffect(() => {
    track('pet_share_opened');
  }, []);

  const openTemplate = (next: PetShareTemplate) => {
    track('pet_share_template_selected', { template: next });
    setShareError(null);
    router.push({ pathname: '/pet-share-format', params: { template: next } });
  };

  const share = async (template: PetShareTemplate, format: ShareCardFormat) => {
    setSharing(true);
    setShareError(null);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        setShareError(t('reveal.shareUnavailable'));
        return;
      }
      const uri = await captureRef(refs[template][format], { format: 'png', result: 'tmpfile' });
      track('pet_share_card_generated', { template, format });
      await Sharing.shareAsync(uri, { dialogTitle: t('petShare.shareDialogTitle') });
      track('pet_share_completed', { template, format });
    } catch {
      setShareError(t('reveal.shareError'));
    } finally {
      setSharing(false);
    }
  };

  const shareRef = useRef(share);
  useEffect(() => {
    shareRef.current = share;
  });

  useFocusEffect(
    useCallback(() => {
      if (!petShareChoice) return;
      consumePetShareChoiceAction();
      void shareRef.current(petShareChoice.template, petShareChoice.format);
    }, [petShareChoice, consumePetShareChoiceAction]),
  );

  if (pet.isLoading) {
    return (
      <Screen testID="pet-share-screen-loading">
        <Loading testID="pet-share-loading" />
      </Screen>
    );
  }

  const portraitUrl = pet.data?.avatarUri ?? pet.data?.photoUri;
  if (!pet.data || !portraitUrl) {
    return (
      <Screen testID="pet-share-unavailable">
        <Card className="gap-3">
          <Text role="heading">{t('petShare.unavailableTitle')}</Text>
          <Text className="text-muted-foreground">{t('petShare.unavailableBody')}</Text>
        </Card>
      </Screen>
    );
  }

  const birthdayToday = isBirthdayOn(pet.data.birthdate);

  return (
    <Screen testID="pet-share-screen">
      <Text className="text-muted-foreground">{t('petShare.subtitle', { name: pet.data.name })}</Text>

      <Card className="p-0 py-1">
        <ListItem
          testID="pet-share-identity"
          icon="person.text.rectangle"
          title={t('petShare.identity.title')}
          subtitle={t('petShare.identity.description')}
          onPress={() => {
            if (sharing) return;
            openTemplate('identity');
          }}
        />
        <View className="mx-4 h-px bg-border" />
        <ListItem
          testID="pet-share-birthday"
          icon="birthday.cake"
          title={t('petShare.birthday.title')}
          subtitle={birthdayToday ? t('petShare.birthday.available') : t('petShare.birthday.waiting')}
          onPress={
            birthdayToday
              ? () => {
                  if (sharing) return;
                  openTemplate('birthday');
                }
              : undefined
          }
        />
      </Card>

      {shareError ? (
        <Banner tone="error" testID="pet-share-error" message={shareError} />
      ) : null}

      <View pointerEvents="none" style={{ position: 'absolute', left: -9999, top: -9999 }}>
        {(['identity', ...(birthdayToday ? (['birthday'] as const) : [])] as const).flatMap((cardTemplate) =>
          (['stories', 'feed'] as const).map((format) => (
            <PetShareCard
              key={`${cardTemplate}-${format}`}
              ref={refs[cardTemplate][format]}
              pet={pet.data!}
              portraitUrl={portraitUrl}
              template={cardTemplate}
              format={format}
            />
          ))
        )}
      </View>
    </Screen>
  );
}
