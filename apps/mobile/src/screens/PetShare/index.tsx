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
  // #502: só o TÍTULO depende do fetch (o nome do pet chega depois de resolver o `petId`), e
  // título não é header. `headerShown`/`headerLargeTitle` voltaram para
  // `(tabs)/(pet-profile)/_layout.tsx` (regra derivada 3, docs/design/navegacao.md §2.1) e a tela
  // entrega só o texto, pelo mesmo mecanismo que pagou o débito do `DrPetChat`. O fallback cobre
  // o instante de loading, em que `pet.data` ainda não existe.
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

  // #508: o antigo `SharePickerSheet` (prop `visible`) virou a rota `/pet-share-format` — o
  // TEMPLATE (identity/birthday) é decidido AQUI, no toque, e viaja como param de rota; a rota só
  // escolhe o FORMATO (stories/feed) e devolve os dois via `useSheetReturnStore.petShareChoice`.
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

  // `share` fecha sobre `refs`/`pet.data`/`t` e é redefinida a cada render (como antes da
  // conversão); a ref evita que o efeito de foco abaixo capture uma versão velha dela sem
  // precisar listar tudo isso como dependência — o mesmo problema que `acceptingRef` resolve em
  // `ConsentScreen`, aqui pro lado da closure em vez do double-tap. A atualização mora num
  // `useEffect` (não durante o render) porque mutar `.current` no corpo do componente é o que a
  // regra `react-hooks/refs` do React Compiler proíbe.
  const shareRef = useRef(share);
  useEffect(() => {
    shareRef.current = share;
  });

  // A escolha do sheet `/pet-share-format` fica em `useSheetReturnStore.petShareChoice` até a
  // rota fechar (rotas `formSheet` não aceitam callback — mesmo mecanismo do `/another-cartoon`,
  // #347). Por FOCO, não por montagem: esta tela continua montada por baixo do sheet o tempo
  // todo — é o que garante que os refs dos `PetShareCard` pré-renderizados abaixo continuam
  // vivos quando a escolha volta. O par (template + formato) vem inteiro do marcador, não de
  // estado local: confiar em estado local sobrevivendo à navegação é a suposição que a #508
  // já puniu uma vez.
  useFocusEffect(
    useCallback(() => {
      if (!petShareChoice) return;
      consumePetShareChoiceAction();
      void shareRef.current(petShareChoice.template, petShareChoice.format);
    }, [petShareChoice, consumePetShareChoiceAction]),
  );

  // #502 (padroes-de-tela.md §8 regra 2): UM `Screen`, mesma variante nos quatro ramos. Antes
  // eram três `SafeAreaView` montados à mão, cada um com bordas próprias — e a tela pulava quando
  // o pet chegava.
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
      {/* #377: título grande saiu do corpo — o header nativo já mostra o mesmo texto
          (`screenTitle`), mesmo padrão de vaccinations/weights/diets/medications. */}
      <Text className="text-muted-foreground">{t('petShare.subtitle', { name: pet.data.name })}</Text>

      {/* #502: as duas opções viraram LINHAS (`ListItem`), não cards com pílula dentro. A linha
          inteira é o alvo — `hierarquia-de-botoes.md` §3 classifica "linha de lista com chevron"
          como o que NÃO é botão, e ter duas pílulas idênticas ("Escolher formato") empilhadas era
          justamente a hierarquia plana que aquele doc mede. */}
      <Card className="p-0 py-1">
        <ListItem
          testID="pet-share-identity"
          icon="person.text.rectangle"
          title={t('petShare.identity.title')}
          subtitle={t('petShare.identity.description')}
          // O guarda fica DENTRO do `onPress`, não em `onPress={sharing ? undefined : …}`: sem
          // `onPress` o `ListItem` vira `View` pura e o chevron some, então a linha piscaria de
          // "tocável" para "não tocável" durante a captura.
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
          // Fora do aniversário a linha NÃO tem `onPress`: vira `View` pura, sem chevron e sem
          // `accessibilityRole` — nada promete um toque que não acontece. É a mesma informação que
          // o card antigo dava escondendo o botão, agora sem esconder a linha.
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
