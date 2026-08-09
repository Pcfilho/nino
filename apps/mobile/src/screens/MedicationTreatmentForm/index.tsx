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
const blank = (): CreateMedicationInput => ({
  name: '',
  dosage: '',
  times: ['08:00'],
  startsAt: today(),
  endsAt: null,
  instructions: null,
  active: true,
});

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

export function MedicationTreatmentFormScreen() {
  const { t } = useTranslation();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  const { petId = '', id } = useLocalSearchParams<{ petId?: string; id?: string }>();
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
