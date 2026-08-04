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

// #404 (regra 1): o perfil NÃO hospeda mais o formulário — ele é a rota `/pet-profile-form`,
// empurrada no stack da tab Perfil. A rota não recebe param nenhum: `usePetProfile()` é query de
// singular, então quem decide entre criar e editar é o próprio cache (ver o comentário de contrato
// em `PetProfileForm`). Saiu com ele o par `editing`/`creating`, que era o `showForm` desta tela
// com dois nomes.
const openForm = () => router.push('/pet-profile-form');

// #502: a porta permanente do paywall. O `source` viaja como param para que o `paywall_shown` da
// tela saiba de QUAL porta o tutor veio — sem isso, medir a política de monetização é impossível
// (`docs/product/monetization.md` §7 da emenda) e o jeito errado de resolver seria inventar um
// segundo evento ao lado do que já existe.
const openPaywall = () => router.push({ pathname: '/paywall', params: { source: 'pet_profile' } });

export function PetProfileScreen() {
  const { t } = useTranslation();
  const profile = usePetProfile();
  const weights = useWeights(profile.data?.id ?? '');
  const { isPro } = useBilling();
  // #369/#508: mesmo mecanismo do "Fazer outro" da casa anônima (#347) — a rota `/new-cartoon`
  // não aceita callback, então o motivo escolhido fica em `useSheetReturnStore.newCartoonAction`
  // até a rota fechar, e este efeito de foco consome o sinal (ver abaixo).
  const newCartoonAction = useSheetReturnStore((state) => state.newCartoonAction);
  const consumeNewCartoonAction = useSheetReturnStore((state) => state.consumeNewCartoonAction);

  const petId = profile.data?.id;
  // #369/#508: `/new-cartoon` grava o motivo aqui antes de `router.back()` (não aceita callback,
  // mesma receita do `/another-cartoon` — ver `useSheetReturnStore`). Consumo por FOCO, não por
  // montagem: é só depois que a rota fecha e devolve o foco ao Perfil que existe um "de volta"
  // para decidir a navegação seguinte.
  useFocusEffect(
    useCallback(() => {
      if (!newCartoonAction || !petId) return;
      consumeNewCartoonAction();
      // O `petId` é o que amarra a geração ao pet certo (`generation_jobs.pet_id`). O BALDE não
      // viaja daqui: o servidor classifica pelo histórico da identidade
      // (`classifyGenerationBucket`), e como este tutor já gerou pelo menos uma vez — é o
      // cartoon que ele está olhando — a geração cai em `regeneration` sozinha. O contrato de
      // enqueue nem aceita campo de balde, e é assim que o teto de custo do #335 fica do lado que
      // não dá para o cliente mentir.
      trackWithSession('new_cartoon_confirmed', {
        source: 'pet_profile',
        tag_count: newCartoonAction.tags.length,
      });
      // `push`, nunca `replace`: a captura empilha por cima do Perfil, então desistir no meio
      // devolve o tutor ao pet dele em vez de deixá-lo num beco (§9.5).
      router.push({ pathname: '/capture', params: { petId } });
    }, [consumeNewCartoonAction, newCartoonAction, petId])
  );

  // #502 (`padroes-de-tela.md` §8 regra 2): UM `Screen`, a MESMA variante nos quatro ramos, e o
  // mesmo `testID` de tela em todos. Antes o ramo de carga montava um `SafeAreaView` centralizado
  // e o de conteúdo montava um `FormScreen` — shells diferentes, então a tela PULAVA no instante
  // em que os dados chegavam.
  if (profile.isLoading) {
    return (
      <Screen testID="pet-profile-screen" scrollTestID="pet-profile-scroll">
        <Loading testID="pet-profile-loading" />
      </Screen>
    );
  }

  return (
    <Screen testID="pet-profile-screen" scrollTestID="pet-profile-scroll">
      {/* #377: header saiu daqui — estava duplicado nos dois ramos de render (loading e
          conteúdo), com o mesmo título copiado. Agora é fonte única em
          `(tabs)/(pet-profile)/_layout.tsx` (regra derivada 3, docs/design/navegacao.md §2.1). */}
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
          {/* #227/#228: Perfil é só identidade, e "RG e cards do pet" é o CTA principal da tela
                (compartilhar a carteirinha, eco do protótipo). Continua sendo o ÚNICO botão
                laranja aqui — `padroes-de-tela.md` §5: "a ação que a tela existe para pedir, no
                máximo uma". #502: o resto virou LINHA (`ListItem`) em vez de pílula branca
                repetida, que é o que `hierarquia-de-botoes.md` §3 classifica como o que NÃO é
                botão: navegação com chevron. */}
          <Button
            testID="pet-profile-share-cards"
            title={t('petProfile.shareCards')}
            onPress={() =>
              router.push({ pathname: '/pet-share', params: { petId: profile.data!.id } })
            }
          />

          <Card className="p-0 py-1">
            {/* #369: gerar um cartoon novo mora JUNTO do cartoon atual (decisão do Paulo,
                  2026-07-22) — o pet muda com o tempo e até então não havia caminho nenhum de
                  volta para a captura. Recusado no grill: exigir Pro para gerar de novo
                  (`docs/product/monetization.md`, regra de ouro — lock só em superfície de desejo,
                  nunca no loop de cuidado). */}
            <ListItem
              testID="pet-profile-new-cartoon"
              icon="sparkles"
              title={t('petProfile.newCartoon.cta')}
              onPress={() => {
                trackWithSession('new_cartoon_cta_tapped', { source: 'pet_profile' });
                // #508: sheet é ROTA — a apresentação nativa mora em `_layout.tsx` (regra 8,
                // CLAUDE.md), nunca dentro do componente de tela. O `petName` viaja como param
                // porque é o que a rota precisa para a pergunta; o `petId` fica aqui: é o retorno
                // (`newCartoonAction`, acima) que decide empilhar `/capture`.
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
            {/* #502 · O ENDEREÇO PERMANENTE DO PAYWALL (lacuna §5.3 de `navegacao.md`).
                  `docs/product/monetization.md` (emenda 2026-07-22, decisão 4) chama o paywall de
                  DESTINO de um gesto voluntário, nunca passagem — e destino precisa de endereço
                  que o tutor consiga achar sozinho, todo dia. É esta linha.

                  Superfície de DESEJO, nunca de culpa (regra de ouro do mesmo doc): ela vive no
                  documento do pet, ao lado de conta e ajustes, e NÃO em nenhuma tela onde o tutor
                  registra cuidado. Quem já é Pro não recebe convite nenhum — sem `onPress`, a
                  linha vira `View` pura e nem chevron promete: upsell para quem já paga é o que a
                  ADR 0007 §3 proíbe como desonesto. */}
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

// Hairline entre linhas irmãs de um mesmo cartão. `mx-4` alinha com o padding horizontal do
// `ListItem`, de modo que o traço começa depois do ícone, como na lista agrupada do iOS.
function RowDivider() {
  return <View className="mx-4 h-px bg-border" />;
}
