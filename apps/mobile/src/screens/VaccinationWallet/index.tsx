import type { CoreVaccineKey } from '@nino/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import {
  Banner,
  Card,
  EmptyState,
  ListItem,
  Loading,
  NinoGuide,
  Screen,
  SFSymbol,
  StatusChip,
  Text,
  type StatusChipStatus,
} from '@/components/ui';
import { colors } from '@/constants/tokens';
import { useCoreVaccinationWallet, useImmunizations } from '@/hooks/queries/useImmunizations';
import { usePetProfileById } from '@/hooks/queries/usePetProfile';
import { cn } from '@/lib/cn';
import { coreVaccineNameKeys } from '@/lib/pets/coreVaccines';

// #404 (regra 1): a lista NÃO hospeda mais o formulário — ele é a rota `/immunization`, empurrada
// no stack da tab Saúde. `id` presente = editar aquele registro; ausente = criar. O terceiro param
// existe pelas linhas do NÚCLEO, que são afordância de criar antes de existir registro: elas
// mandam a CHAVE do núcleo (enum do contrato), e é o formulário que resolve o nome por
// `coreVaccineNameKeys` + `t()` — o nome já resolvido nunca viaja (ver comentário do
// `ImmunizationForm`).
const openForm = (
  petId: string,
  seed: { id?: string; coreVaccineKey?: CoreVaccineKey } = {}
) =>
  router.push({
    pathname: '/immunization',
    params: { petId, ...(seed.id ? { id: seed.id } : {}), ...(seed.coreVaccineKey ? { coreVaccineKey: seed.coreVaccineKey } : {}) },
  });

export function VaccinationWalletScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ petId?: string }>();
  const petId = params.petId ?? '';
  const pet = usePetProfileById(petId);
  const petName = pet.data?.name ?? t('common.petFallbackName');
  const species = pet.data?.species;
  const list = useImmunizations(petId);
  const core = useCoreVaccinationWallet(petId, Boolean(species));
  const rows = list.data ?? [];
  const coreRows = core.data?.items ?? [];
  const extraRows = rows.filter((row) => row.coreVaccineKey === null);

  return (
    <Screen variant="list" testID="vaccination-wallet-screen" scrollTestID="vaccination-wallet-scroll">
      {/* #373: header saiu daqui — agora é declarado em `(tabs)/(health)/_layout.tsx` (regra
          derivada 3, docs/design/navegacao.md §2.1: headerShown é do _layout, nunca da tela). */}
      {list.isLoading || core.isLoading || pet.isLoading ? (
        <Loading testID="vaccination-wallet-loading" />
      ) : null}
      {list.isOfflineFallback ? (
        <Banner tone="info" testID="vaccination-wallet-offline" message={t('vaccinations.offline')} />
      ) : null}
      {list.error || core.error ? (
        <Banner tone="error" testID="vaccination-wallet-error" message={t('vaccinations.error')} />
      ) : null}
      {!pet.isLoading && !species ? (
        <EmptyState
          testID="vaccination-wallet-empty"
          expression="guiando"
          title={t('vaccinations.unknownSpeciesTitle')}
          body={t('vaccinations.unknownSpeciesBody')}
          ctaLabel={t('vaccinations.completeProfile')}
          onPressCta={() => router.push('/pet-profile')}
        />
      ) : null}
      {species ? (
        <>
          <NinoGuide
            testID="vaccination-wallet-guide"
            variant="inline"
            expression="guiando"
            message={t('vaccinations.guide', { name: petName })}
          />
          <Card className="overflow-hidden p-0" testID="vaccination-core-list">
            {coreRows.map((item, index) => {
              const record = item.latestImmunization;
              return (
                <VaccineRow
                  key={item.key}
                  testID={`vaccination-core-${item.key.replace('_', '-')}`}
                  name={t(coreVaccineNameKeys[item.key])}
                  status={item.status}
                  administeredAt={record?.administeredAt}
                  divided={index > 0}
                  onPress={() =>
                    record
                      ? openForm(petId, { id: record.id })
                      : openForm(petId, { coreVaccineKey: item.key })
                  }
                />
              );
            })}
            {extraRows.map((row) => (
              <VaccineRow
                key={row.id}
                testID={`vaccination-card-${row.id}`}
                name={row.name}
                status={row.status}
                administeredAt={row.administeredAt}
                divided
                onPress={() => openForm(petId, { id: row.id })}
              />
            ))}
          </Card>
          <Pressable
            accessibilityRole="button"
            testID="vaccination-add-other"
            onPress={() => openForm(petId)}
            className="min-h-12 flex-row items-center justify-center gap-2"
          >
            <SFSymbol name="plus" size={17} color={colors.foreground} />
            <Text className="font-semibold text-foreground">{t('vaccinations.addOther')}</Text>
          </Pressable>
          <Card className="mt-6 gap-3" testID="vaccination-core-explainer">
            <View className="flex-row items-center gap-2">
              <SFSymbol name="shield.checkered" size={19} color={colors['sage-ink']} />
              <Text role="heading">{t('vaccinations.coreInfo.title')}</Text>
            </View>
            <Text className="text-sm text-ink-soft">{t('vaccinations.coreInfo.body')}</Text>
            <View className="h-px bg-border" />
            <Text role="heading">{t('vaccinations.coreInfo.noDatesTitle')}</Text>
            <Text className="text-sm text-ink-soft">{t('vaccinations.coreInfo.noDatesBody')}</Text>
            <Text className="text-xs text-ink-soft">{t('vaccinations.coreInfo.source')}</Text>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

/**
 * A linha da carteira, sobre o `ListItem` do DS (`padroes-de-tela.md` §7): a LINHA INTEIRA é o
 * alvo, o estado vive num `StatusChip` e a data fica no subtítulo como fato.
 *
 * `CoreVaccinationStatus` já é, campo a campo, o `StatusChipStatus` — os três estados do contrato
 * (`immunizationStatusSchema`) mais o `not_registered` das linhas do núcleo que ainda não têm
 * registro. É por isso que a tela não traduz enum nenhum aqui.
 */
function VaccineRow({
  testID,
  name,
  status,
  administeredAt,
  divided,
  onPress,
}: {
  testID: string;
  name: string;
  status: StatusChipStatus;
  administeredAt?: string;
  divided?: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const label =
    status === 'not_registered'
      ? t('vaccinations.notRegistered')
      : t(`vaccinations.status.${status}`);

  return (
    <View className={cn(divided && 'border-t border-border')}>
      <ListItem
        testID={testID}
        title={name}
        subtitle={administeredAt ? t('vaccinations.registeredAt', { date: administeredAt }) : undefined}
        icon="syringe.fill"
        status={<StatusChip testID={`${testID}-status`} status={status} label={label} />}
        onPress={onPress}
      />
    </View>
  );
}
