import type { CoreVaccineKey, CreateImmunizationInput, Immunization, ImmunizationKind } from '@nino/shared';
import {
  coreVaccineKeySchema,
  createImmunizationSchema,
  IMMUNIZATION_NAME_MAX_LENGTH,
  IMMUNIZATION_NOTES_MAX_LENGTH,
  IMMUNIZATION_PRODUCT_MAX_LENGTH,
} from '@nino/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { FormField, FormLayout, FormSeedGate, type FormScreenIds } from '@/components/forms';
import { Button, DateField, Text, TextField } from '@/components/ui';
import {
  useCreateImmunization,
  useDeleteImmunization,
  useImmunizations,
  useUpdateImmunization,
} from '@/hooks/queries/useImmunizations';
import { cn } from '@/lib/cn';
import { coreVaccineNameKeys } from '@/lib/pets/coreVaccines';
import { petVoiceKey } from '@/lib/petVoice';
import { useSettingsStore } from '@/stores/useSettingsStore';

const IDS: FormScreenIds = {
  screen: 'vaccination-form-screen',
  scroll: 'vaccination-form-scroll',
  loading: 'vaccination-form-loading',
  notFound: 'vaccination-form-not-found',
  form: 'vaccination-form',
  error: 'vaccination-form-error',
  save: 'vaccination-save',
};

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

// #404 (regra 2): `administeredAt` era `''` — placeholder legítimo pro TextInput livre que
// existia antes, mas o `DateField` (picker nativo) não representa "sem data": o widget do SO
// sempre mostra um dia. `today()` é o mesmo valor inicial das telas irmãs, pelo mesmo motivo.
const emptyForm: CreateImmunizationInput = {
  kind: 'vaccine',
  coreVaccineKey: null,
  name: '',
  product: null,
  administeredAt: today(),
  nextDueAt: null,
  reminderDaysBefore: 7,
  notes: null,
};

type FieldErrors = Partial<
  Record<'name' | 'product' | 'administeredAt' | 'nextDueAt' | 'reminderDaysBefore' | 'notes', string>
>;

// #404 (regra 1, decisão do Paulo de 26/07/2026 — PUSH, e o canon foi emendado junto):
// o formulário da carteira de vacinação é ROTA PRÓPRIA, empurrada dentro do stack da tab Saúde. A
// lista (`/vaccinations`) volta a ser só lista, e o gesto de sair daqui é o "voltar" nativo.
//
// Como o dado atravessa, e por que esta tela precisa de UM param a mais que o piloto: as linhas do
// NÚCLEO (WSAVA) existem na lista antes de existir registro, então "tocar na linha da antirrábica
// ainda não registrada" é um CRIAR que já sabe QUAL vacina é. Isso não cabe em `petId` + `id`, e o
// que viaja é a chave de enum (`coreVaccineKey`), nunca o nome já resolvido: o nome sai de
// `coreVaccineNameKeys` + `t()` nas duas pontas, então não há cópia serializada que envelheça (a
// "segunda verdade" que a regra 2 do padrão proíbe).
//
// Para EDITAR, nenhum dos dois é preciso além do `id`: o registro é lido do MESMO cache do React
// Query que a lista já preencheu (`useImmunizations`), e isso vale também para os registros do
// núcleo — `immunizations.service.ts` deriva `latestImmunization` do `coreWallet` do MESMO
// `repo.list(petId, userId)` que alimenta `GET /pets/:petId/immunizations`, então o registro que a
// linha do núcleo mostra está na lista. Não há caminho de VOLTA a construir: as três mutações
// invalidam lista e núcleo (`useImmunizations.ts`, `onSuccess`), então a carteira já está
// atualizada quando o "voltar" a revela.
export function ImmunizationFormScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ petId?: string; id?: string; coreVaccineKey?: string }>();
  const petId = params.petId ?? '';
  const id = params.id;
  const list = useImmunizations(petId);
  const record = id ? list.data?.find((row) => row.id === id) : undefined;
  // O param vem de URL, e URL é entrada não confiável: `coreVaccineNameKeys[chave]` com uma chave
  // inventada devolveria `undefined` e `t(undefined)` derruba a tela. Chave que o enum do contrato
  // não reconhece cai no caso "adicionar outra vacina" (sem núcleo), que é o pior caso benigno.
  const coreKey = coreVaccineKeySchema.safeParse(params.coreVaccineKey);

  return (
    <FormSeedGate
      ids={IDS}
      seeded={!id || Boolean(record)}
      loading={list.isLoading}
      message={t('vaccinations.error')}
    >
      <ImmunizationForm
        petId={petId}
        record={record ?? null}
        coreVaccineKey={coreKey.success ? coreKey.data : null}
      />
    </FormSeedGate>
  );
}

function ImmunizationForm({
  petId,
  record,
  coreVaccineKey,
}: {
  petId: string;
  record: Immunization | null;
  coreVaccineKey: CoreVaccineKey | null;
}) {
  const { t } = useTranslation();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  const create = useCreateImmunization(petId);
  const update = useUpdateImmunization(petId);
  const remove = useDeleteImmunization(petId);
  const [form, setForm] = useState<CreateImmunizationInput>(() => {
    if (record) {
      const {
        id: _id,
        petId: _petId,
        status: _status,
        createdAt: _createdAt,
        updatedAt: _updatedAt,
        ...input
      } = record;
      return { ...input, coreVaccineKey: record.coreVaccineKey ?? null };
    }
    if (coreVaccineKey) {
      return { ...emptyForm, coreVaccineKey, name: t(coreVaccineNameKeys[coreVaccineKey]) };
    }
    return emptyForm;
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const set = <K extends keyof CreateImmunizationInput>(
    key: K,
    value: CreateImmunizationInput[K]
  ) => {
    setForm((old) => ({ ...old, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const save = async () => {
    // #404 (regra 8, mesmo espírito do piloto): valida contra o MESMO schema Zod que a API usa,
    // em vez de reimplementar faixa/limite na tela.
    const parsed = createImmunizationSchema.safeParse(form);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (
          (key === 'name' ||
            key === 'product' ||
            key === 'administeredAt' ||
            key === 'nextDueAt' ||
            key === 'reminderDaysBefore' ||
            key === 'notes') &&
          !next[key]
        ) {
          next[key] = t(`vaccinations.validation.${key}`);
        }
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    const reminder = {
      title: t(petVoiceKey('vaccinations.reminderTitle', petVoiceEnabled)),
      body: t(petVoiceKey('vaccinations.reminderBody', petVoiceEnabled), { name: form.name }),
    };
    if (record) await update.mutateAsync({ id: record.id, input: parsed.data, reminder });
    else await create.mutateAsync({ input: parsed.data, reminder });
    router.back();
  };

  return (
    <FormLayout
      ids={IDS}
      systemError={create.error || update.error || remove.error ? t('vaccinations.error') : null}
      saving={create.isPending || update.isPending}
      saveDisabled={!form.name.trim() || !form.administeredAt}
      onSave={save}
      footerExtra={
        // Excluir é o único botão do rodapé que sobrevive à mudança de rota: a lista não tem
        // afordância de excluir por linha (a linha ABRE o registro), então este é o único caminho
        // de exclusão da carteira. "Cancelar" saiu — sair daqui é o "voltar" nativo.
        record ? (
          <Button
            variant="ghost"
            icon="trash"
            testID="vaccination-delete-current"
            title={t('vaccinations.delete')}
            onPress={() => void remove.mutateAsync(record.id).then(() => router.back())}
          />
        ) : null
      }
    >
      <View className="flex-row gap-2">
        {(['vaccine', 'dewormer', 'flea_tick'] as ImmunizationKind[]).map((kind) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: form.kind === kind }}
            key={kind}
            testID={`vaccination-kind-${kind.replace('_', '-')}`}
            onPress={() => set('kind', kind)}
            className={cn(
              'flex-1 rounded-card border bg-card px-2 py-3',
              form.kind === kind ? 'border-primary' : 'border-border'
            )}
          >
            <Text className="text-center text-sm">{t(`vaccinations.kind.${kind}`)}</Text>
          </Pressable>
        ))}
      </View>

      <TextField
        testID="vaccination-name-input"
        label={t('vaccinations.name')}
        value={form.name}
        onChangeText={(v) => set('name', v)}
        autoCapitalize="words"
        maxLength={IMMUNIZATION_NAME_MAX_LENGTH}
        error={fieldErrors.name}
      />

      <TextField
        testID="vaccination-product-input"
        label={t('vaccinations.product')}
        value={form.product ?? ''}
        onChangeText={(v) => set('product', v || null)}
        autoCapitalize="words"
        maxLength={IMMUNIZATION_PRODUCT_MAX_LENGTH}
        error={fieldErrors.product}
      />

      <FormField label={t('vaccinations.administeredAt')}>
        <DateField
          testID="vaccination-administered-input"
          label={t('vaccinations.administeredAt')}
          value={form.administeredAt}
          onChange={(v) => set('administeredAt', v)}
          error={fieldErrors.administeredAt}
        />
      </FormField>

      {/* #404 (regra 2) — DECISÃO DO DONO de 26/07/2026, registrada em `gh issue view 404
          --comments`: os três campos de data OPCIONAL do app (`nextDueAt` aqui,
          `MedicationCalendar.endsAt`, `PetProfile.birthdate`) continuam TEXTO. O picker nativo
          não tem estado vazio — sempre mostra um dia — e num campo opcional isso apagaria a
          resposta "não tem". As alternativas recusadas foram picker com interruptor "sem data"
          (UI nova, exigiria gate de arte) e picker sempre preenchido (que mentiria sobre o
          dado). Isto não é "não mude sem perguntar": é decisão tomada. */}
      <TextField
        testID="vaccination-next-due-input"
        label={t('vaccinations.nextDueAt')}
        value={form.nextDueAt ?? ''}
        onChangeText={(v) => set('nextDueAt', v || null)}
        placeholder={t('vaccinations.optionalDatePlaceholder')}
        error={fieldErrors.nextDueAt}
      />

      <TextField
        testID="vaccination-reminder-days-input"
        label={t('vaccinations.reminderDays')}
        value={String(form.reminderDaysBefore ?? 7)}
        onChangeText={(v) => set('reminderDaysBefore', Number(v) || 0)}
        keyboardType="number-pad"
        error={fieldErrors.reminderDaysBefore}
      />

      <TextField
        testID="vaccination-notes-input"
        label={t('vaccinations.notes')}
        value={form.notes ?? ''}
        onChangeText={(v) => set('notes', v || null)}
        multiline
        maxLength={IMMUNIZATION_NOTES_MAX_LENGTH}
        error={fieldErrors.notes}
      />
    </FormLayout>
  );
}
