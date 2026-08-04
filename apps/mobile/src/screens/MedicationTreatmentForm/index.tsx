import type { CreateMedicationInput, Medication } from '@nino/shared';
import {
  createMedicationSchema,
  MEDICATION_DOSAGE_MAX_LENGTH,
  MEDICATION_INSTRUCTIONS_MAX_LENGTH,
  MEDICATION_NAME_MAX_LENGTH,
  MEDICATION_TIMES_MAX,
  MEDICATION_TIMES_MIN,
} from '@nino/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { FormField, FormLayout, FormSeedGate, type FormScreenIds } from '@/components/forms';
import { Button, DateField, FieldError, TextField, TimeField } from '@/components/ui';
import {
  useCreateMedication,
  useMedications,
  useUpdateMedication,
} from '@/hooks/queries/useMedications';
import { medicationReminderCopy } from '@/lib/medications/reminderCopy';
import { petVoiceKey } from '@/lib/petVoice';
import { useSettingsStore } from '@/stores/useSettingsStore';

const IDS: FormScreenIds = {
  screen: 'medication-form-screen',
  scroll: 'medication-form-scroll',
  loading: 'medication-form-loading',
  notFound: 'medication-form-not-found',
  form: 'medication-form',
  error: 'medication-form-error',
  save: 'medication-save',
};

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
// #249 (herança, não regressão): o defeito original era um `TextInput` LIVRE que abria com
// "08:00" já escrito — digitar por cima sem selecionar tudo primeiro CONCATENAVA ("08:0008:00"),
// porque o cursor pousava no fim de um valor de TEXTO real. `times` virou lista de linhas com
// picker nativo (regra 3, #404, mesma peça `TimeField` do #563/DietPlan) — não existe mais
// `onChangeText` livre pra concatenar em cima, então pré-preencher a primeira linha com "08:00"
// (piso de `MEDICATION_TIMES_MIN`, mesmo valor default do `DietPlan`) é seguro: o tutor troca o
// horário abrindo o picker, nunca digitando por cima de um texto cru.
const blank = (): CreateMedicationInput => ({
  name: '',
  dosage: '',
  times: ['08:00'],
  startsAt: today(),
  endsAt: null,
  instructions: null,
  active: true,
});

// #404 (regra 3/8, mesma peça do `DietPlan`/#563): valor default de uma linha NOVA — sobe de
// hora em hora a partir das 08:00 até achar um horário ainda não usado. `times` exige valores
// únicos (schema `medication.ts`), então repetir o horário existente criaria um erro que o
// tutor só veria depois de tocar "salvar" — evitável de graça aqui.
function nextDefaultTime(existing: string[]): string {
  for (let hour = 8; hour < 8 + 24; hour++) {
    const candidate = `${String(hour % 24).padStart(2, '0')}:00`;
    if (!existing.includes(candidate)) return candidate;
  }
  return existing[0] ?? '08:00';
}

type FieldErrors = Partial<
  Record<'name' | 'dosage' | 'times' | 'startsAt' | 'endsAt' | 'instructions', string>
>;

// #404 (regra 1, decisão do Paulo de 26/07/2026 — PUSH, e o canon foi emendado junto):
// o formulário de TRATAMENTO é ROTA PRÓPRIA, empurrada dentro do stack da tab Saúde. A agenda
// (`/medications`) volta a ser só agenda, e o gesto de sair daqui é o "voltar" nativo.
//
// O que NÃO atravessou, e por quê: a agenda hospedava três coisas no mesmo componente, e só uma
// delas é formulário.
//   1. A NAVEGAÇÃO DE DIA (dia anterior/próximo, `date`) fica lá: ela é a lente da agenda de doses,
//      não do tratamento. Trazê-la pra cá daria ao formulário um estado que ele não usa e faria o
//      "voltar" perder o dia que o tutor estava olhando.
//   2. O WARM-UP DE PERMISSÃO (`usePermissionWarmUp` + `useSheetReturnStore`, com
//      `source: 'medication-calendar'`) fica lá: ele liga os lembretes da AGENDA inteira, não deste
//      tratamento, e o par push `/permission-warmup` → `completePermissionWarmUp` → consumo no
//      efeito da agenda é a rota que o #578/#589 acabou de consertar. Duplicá-la aqui criaria uma
//      segunda origem para o mesmo `source`, que é exatamente a ambiguidade que a #372 §5.1 chama
//      de lacuna.
//   3. O sheet de dose do #380 (overlay global, sem rota, resolvido em `AppProviders`) não é tocado.
//
// Como o dado atravessa: só `petId` e `id`. O tratamento é lido do MESMO cache do React Query que a
// agenda já preencheu (`useMedications`, mesma `queryKey`). Não há caminho de VOLTA a construir: as
// mutações invalidam lista e agenda (`useMedications.ts`, `onSuccess`), então a agenda já está
// atualizada quando o "voltar" a revela.
export function MedicationTreatmentFormScreen() {
  const { t } = useTranslation();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  const { petId = '', id } = useLocalSearchParams<{ petId?: string; id?: string }>();
  // A copy genérica vai junto porque esta rota compartilha a `queryKey` com a agenda: se o fetch
  // acontecer AQUI (cold start), é este chamador que reagenda os lembretes de todos os tratamentos.
  const list = useMedications(petId, medicationReminderCopy(t, petVoiceEnabled));
  const record = id ? list.data?.find((row) => row.id === id) : undefined;

  return (
    <FormSeedGate
      ids={IDS}
      seeded={!id || Boolean(record)}
      loading={list.isLoading}
      message={t('medications.error')}
    >
      <MedicationTreatmentForm petId={petId} record={record ?? null} />
    </FormSeedGate>
  );
}

function MedicationTreatmentForm({
  petId,
  record,
}: {
  petId: string;
  record: Medication | null;
}) {
  const { t } = useTranslation();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  const create = useCreateMedication(petId);
  const update = useUpdateMedication(petId);
  const [form, setForm] = useState<CreateMedicationInput>(() => {
    if (!record) return blank();
    const { id: _id, petId: _petId, createdAt: _createdAt, updatedAt: _updatedAt, ...input } = record;
    return input;
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const set = <K extends keyof CreateMedicationInput>(key: K, value: CreateMedicationInput[K]) => {
    setForm((old) => ({ ...old, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };
  const setTimes = (nextTimes: string[]) => {
    setForm((current) => ({ ...current, times: nextTimes }));
    setFieldErrors((prev) => ({ ...prev, times: undefined }));
  };
  // Regra 8 (#404, mesmo tratamento do DietPlan/#563): a UI torna o limite do schema
  // (`MEDICATION_TIMES_MIN`/`MEDICATION_TIMES_MAX`, 1-8 horários únicos) impossível de violar
  // por "adicionar"/"remover" — o botão de adicionar some no teto, o de remover some no piso, em
  // vez dos dois só falharem no submit.
  const addTime = () => {
    if (form.times.length >= MEDICATION_TIMES_MAX) return;
    setTimes([...form.times, nextDefaultTime(form.times)]);
  };
  const updateTime = (index: number, value: string) => {
    setTimes(form.times.map((time, i) => (i === index ? value : time)));
  };
  const removeTime = (index: number) => {
    if (form.times.length <= MEDICATION_TIMES_MIN) return;
    setTimes(form.times.filter((_, i) => i !== index));
  };

  const save = async () => {
    // #404 (regra 8, mesmo espírito das outras 5 telas): valida contra o MESMO schema Zod que a
    // API usa, em vez de reimplementar faixa/limite/unicidade dos horários na tela.
    const parsed = createMedicationSchema.safeParse(form);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (
          (key === 'name' ||
            key === 'dosage' ||
            key === 'times' ||
            key === 'startsAt' ||
            key === 'endsAt' ||
            key === 'instructions') &&
          !next[key]
        ) {
          next[key] = t(`medications.validation.${key}`);
        }
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    const copy = {
      title: t(petVoiceKey('medications.reminderTitle', petVoiceEnabled)),
      body: t(petVoiceKey('medications.reminderBody', petVoiceEnabled), {
        name: parsed.data.name,
        dosage: parsed.data.dosage,
      }),
    };
    if (record) await update.mutateAsync({ id: record.id, input: parsed.data, copy });
    else await create.mutateAsync({ input: parsed.data, copy });
    router.back();
  };

  return (
    <FormLayout
      ids={IDS}
      systemError={create.error || update.error ? t('medications.error') : null}
      saving={create.isPending || update.isPending}
      saveDisabled={!form.name.trim() || !form.dosage.trim() || !form.startsAt}
      onSave={save}
    >
      <TextField
        testID="medication-name-input"
        label={t('medications.name')}
        value={form.name}
        onChangeText={(v) => set('name', v)}
        autoCapitalize="words"
        maxLength={MEDICATION_NAME_MAX_LENGTH}
        error={fieldErrors.name}
      />

      <TextField
        testID="medication-dosage-input"
        label={t('medications.dosage')}
        value={form.dosage}
        onChangeText={(v) => set('dosage', v)}
        maxLength={MEDICATION_DOSAGE_MAX_LENGTH}
        error={fieldErrors.dosage}
      />

      {/* Regra 3 (#404): o campo de horários deixa de ser texto livre ("08:00, 12:00") — vira
          lista de linhas, cada uma com o `TimeField` (picker de hora nativo, mesma peça do
          DietPlan/#563 — não um `DateField` com `mode`, ver comentário em DateField.tsx), com
          adicionar/remover por linha. */}
      <FormField label={t('medications.times')} testID="medication-times-section">
        {form.times.map((time, index) => (
          <View key={index} className="flex-row items-center gap-2">
            <View className="flex-1">
              <TimeField
                testID={`medication-time-${index}`}
                label={t('medications.timeRowLabel', { position: index + 1 })}
                value={time}
                onChange={(v) => updateTime(index, v)}
              />
            </View>
            {form.times.length > MEDICATION_TIMES_MIN ? (
              <Button
                variant="ghost"
                icon="trash"
                testID={`medication-time-remove-${index}`}
                title={t('medications.removeTime')}
                onPress={() => removeTime(index)}
              />
            ) : null}
          </View>
        ))}
        <FieldError testID="medication-times-error" message={fieldErrors.times} />
        {form.times.length < MEDICATION_TIMES_MAX ? (
          <Button
            variant="secondary"
            icon="plus"
            testID="medication-time-add"
            title={t('medications.addTime')}
            onPress={addTime}
          />
        ) : null}
      </FormField>

      <FormField label={t('medications.startsAt')}>
        <DateField
          testID="medication-start-input"
          label={t('medications.startsAt')}
          value={form.startsAt}
          onChange={(v) => set('startsAt', v)}
          error={fieldErrors.startsAt}
        />
      </FormField>

      {/* #404 (regra 2) — DECISÃO DO DONO de 26/07/2026, registrada em `gh issue view 404
          --comments`: os três campos de data OPCIONAL do app (`endsAt` aqui,
          `VaccinationWallet.nextDueAt`, `PetProfile.birthdate`) continuam TEXTO. O picker nativo
          não tem estado vazio — sempre mostra um dia — e num campo opcional isso apagaria a
          resposta "não tem": um tratamento sem data de término passaria a ter uma inventada.
          Isto não é "não mude sem perguntar": é decisão tomada. */}
      <TextField
        testID="medication-end-input"
        label={t('medications.endsAt')}
        value={form.endsAt ?? ''}
        onChangeText={(v) => set('endsAt', v || null)}
        placeholder={t('medications.optionalDate')}
        error={fieldErrors.endsAt}
      />

      <TextField
        testID="medication-instructions-input"
        label={t('medications.instructions')}
        value={form.instructions ?? ''}
        onChangeText={(v) => set('instructions', v || null)}
        multiline
        maxLength={MEDICATION_INSTRUCTIONS_MAX_LENGTH}
        error={fieldErrors.instructions}
      />
    </FormLayout>
  );
}
