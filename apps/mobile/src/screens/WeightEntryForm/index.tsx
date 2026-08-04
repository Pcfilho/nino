import type { WeightEntry } from '@nino/shared';
import { createWeightEntrySchema, WEIGHT_NOTES_MAX_LENGTH } from '@nino/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FormField, FormLayout, FormSeedGate, type FormScreenIds } from '@/components/forms';
import { DateField, TextField } from '@/components/ui';
import { useCreateWeight, useUpdateWeight, useWeights } from '@/hooks/queries/useWeights';

const IDS: FormScreenIds = {
  screen: 'weight-entry-screen',
  scroll: 'weight-entry-scroll',
  loading: 'weight-entry-loading',
  notFound: 'weight-entry-not-found',
  form: 'weight-entry-form',
  error: 'weight-entry-error',
  save: 'weight-save',
};

const today = () => {
  const value = new Date();
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
};

type FieldErrors = Partial<Record<'weightKg' | 'measuredAt' | 'notes', string>>;

// #404 (regra 1, decisão do Paulo de 26/07/2026 — PUSH, e o canon foi emendado junto):
// o formulário de peso é ROTA PRÓPRIA, empurrada dentro do stack da tab Saúde. A lista
// (`/weights`) volta a ser só lista, e o gesto de sair daqui é o "voltar" nativo.
//
// Como o dado atravessa: só `petId` e `id` viajam por params. O registro em si é lido do MESMO
// cache do React Query que a lista já preencheu (`useWeights`), então não há segunda fonte de
// verdade nem cópia serializada que envelheça. E não há caminho de VOLTA a construir: as mutações
// invalidam a lista (`useWeights.ts`, `onSuccess`), então a lista já está atualizada quando o
// "voltar" a revela.
export function WeightEntryFormScreen() {
  const { t } = useTranslation();
  const { petId = '', id } = useLocalSearchParams<{ petId?: string; id?: string }>();
  const weights = useWeights(petId);
  const entry = id ? weights.data?.find((row) => row.id === id) : undefined;

  return (
    <FormSeedGate
      ids={IDS}
      seeded={!id || Boolean(entry)}
      loading={weights.isLoading}
      message={t('weights.error')}
    >
      <WeightEntryForm petId={petId} entry={entry ?? null} />
    </FormSeedGate>
  );
}

function WeightEntryForm({ petId, entry }: { petId: string; entry: WeightEntry | null }) {
  const { t } = useTranslation();
  const create = useCreateWeight(petId);
  const update = useUpdateWeight(petId);
  const [weightKg, setWeightKg] = useState(entry ? String(entry.weightKg) : '');
  const [measuredAt, setMeasuredAt] = useState(entry?.measuredAt ?? today());
  const [notes, setNotes] = useState(entry?.notes ?? '');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const clearError = (key: keyof FieldErrors) =>
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));

  const save = async () => {
    const input = {
      weightKg: Number(weightKg.replace(',', '.')),
      measuredAt,
      notes: notes.trim() || null,
    };
    // #404 (regra 8): valida contra o MESMO schema Zod que a API usa, em vez de reimplementar
    // faixa/limite na tela — se `weight.ts` mudar o teto, o formulário segue sem segundo ajuste.
    const parsed = createWeightEntrySchema.safeParse(input);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === 'weightKg' || key === 'measuredAt' || key === 'notes') && !next[key]) {
          next[key] = t(`weights.validation.${key}`);
        }
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    if (entry) await update.mutateAsync({ id: entry.id, input: parsed.data });
    else await create.mutateAsync(parsed.data);
    router.back();
  };

  return (
    <FormLayout
      ids={IDS}
      systemError={create.error || update.error ? t('weights.error') : null}
      saving={create.isPending || update.isPending}
      saveDisabled={!weightKg}
      onSave={save}
    >
      <TextField
        testID="weight-value-input"
        label={t('weights.weightKg')}
        value={weightKg}
        onChangeText={(next) => {
          setWeightKg(next);
          clearError('weightKg');
        }}
        keyboardType="decimal-pad"
        placeholder={t('weights.weightPlaceholder')}
        error={fieldErrors.weightKg}
      />

      <FormField label={t('weights.measuredAt')}>
        <DateField
          testID="weight-date-input"
          label={t('weights.measuredAt')}
          value={measuredAt}
          onChange={(next) => {
            setMeasuredAt(next);
            clearError('measuredAt');
          }}
          error={fieldErrors.measuredAt}
        />
      </FormField>

      <TextField
        testID="weight-notes-input"
        label={t('weights.notes')}
        value={notes}
        onChangeText={(next) => {
          setNotes(next);
          clearError('notes');
        }}
        multiline
        maxLength={WEIGHT_NOTES_MAX_LENGTH}
        error={fieldErrors.notes}
      />
    </FormLayout>
  );
}
