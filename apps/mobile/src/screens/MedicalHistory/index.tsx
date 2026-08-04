import * as Haptics from 'expo-haptics';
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
  StatusChip,
  Text,
} from '@/components/ui';
import {
  useDeleteMedicalRecord,
  useMedicalRecords,
} from '@/hooks/queries/useMedicalRecords';
import { usePetProfileById } from '@/hooks/queries/usePetProfile';

function selectionHaptic() {
  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
}

// #404 (regra 1): a lista NÃO hospeda mais o formulário — ele é a rota `/medical-record`,
// empurrada no stack da tab Saúde. `id` ausente = novo registro; presente = editar aquele.
const openForm = (petId: string, id?: string) => {
  selectionHaptic();
  router.push({ pathname: '/medical-record', params: id ? { petId, id } : { petId } });
};

export function MedicalHistoryScreen() {
  const { t } = useTranslation();
  const { petId = '' } = useLocalSearchParams<{ petId?: string }>();
  const profile = usePetProfileById(petId);
  const list = useMedicalRecords(petId);
  const remove = useDeleteMedicalRecord(petId);

  const error = list.error ?? remove.error;

  return (
    <Screen variant="list" testID="medical-history-screen" scrollTestID="medical-history-scroll">
      {/* #377: header e botão de voltar saíram daqui — agora é o header nativo declarado em
          `(tabs)/(health)/_layout.tsx` (regra derivada 3, docs/design/navegacao.md §2.1),
          mesmo padrão de vacinas/medicação/peso/dieta. Só a `subtitle` fica no corpo. */}
      <Text className="text-muted-foreground">{t('medicalHistory.subtitle')}</Text>
      {list.isLoading ? <Loading testID="medical-history-loading" /> : null}
      {error ? (
        <Banner tone="error" testID="medical-history-error" message={t('medicalHistory.error')} />
      ) : null}
      {list.data?.length === 0 ? (
        <EmptyState
          testID="medical-history-empty"
          title={t('medicalHistory.emptyTitle')}
          body={t('medicalHistory.emptyBody', { name: profile.data?.name ?? t('common.petFallbackName') })}
          portraitUrl={profile.data?.avatarUri}
          ctaLabel={t('medicalHistory.add')}
          onPressCta={() => openForm(petId)}
        />
      ) : null}
      {/* O glass saiu das linhas: no mapa §4 do pack, vidro é CHROME (barra, overlay) e registro
          médico é CONTEÚDO. Card sólido + `ListItem`, como as outras quatro listas da Saúde. */}
      {list.data?.map((row) => (
        <Card
          key={row.id}
          className="gap-2 overflow-hidden p-0"
          testID={`medical-record-card-${row.id}`}
        >
          <ListItem
            testID={`medical-record-row-${row.id}`}
            title={row.title}
            subtitle={`${t(`medicalHistory.type.${row.type}`)} · ${row.occurredAt}`}
            icon="folder.fill"
            status={
              row.attachments.length ? (
                <StatusChip
                  testID={`medical-record-attachments-${row.id}`}
                  status="not_registered"
                  label={t('medicalHistory.attachmentCount', { count: row.attachments.length })}
                />
              ) : undefined
            }
          />
          {row.notes ? <Text className="px-4 text-sm text-ink-soft">{row.notes}</Text> : null}
          <View className="flex-row gap-2 px-4 pb-3">
            <Button
              className="flex-1"
              variant="secondary"
              icon="pencil"
              testID={`medical-record-edit-${row.id}`}
              title={t('medicalHistory.edit')}
              onPress={() => openForm(petId, row.id)}
            />
            <Button
              className="flex-1"
              variant="ghost"
              icon="trash"
              testID={`medical-record-delete-${row.id}`}
              title={t('medicalHistory.delete')}
              onPress={() => void remove.mutateAsync(row.id)}
            />
          </View>
        </Card>
      ))}
      {list.data?.length ? (
        <Button
          testID="medical-record-add"
          icon="plus"
          title={t('medicalHistory.add')}
          onPress={() => openForm(petId)}
        />
      ) : null}
    </Screen>
  );
}
