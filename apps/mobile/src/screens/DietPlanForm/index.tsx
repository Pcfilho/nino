import type { CreateDietPlanInput, DietPlan, PortionUnit } from '@nino/shared';
import {
  createDietPlanSchema,
  DIET_FOOD_NAME_MAX_LENGTH,
  DIET_NOTES_MAX_LENGTH,
  MEALS_PER_DAY_MAX,
  MEALS_PER_DAY_MIN,
} from '@nino/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Switch, View } from 'react-native';

import { FormField, FormLayout, FormSeedGate, type FormScreenIds } from '@/components/forms';
import { Button, FieldError, Text, TextField, TimeField } from '@/components/ui';
import { colors } from '@/constants/tokens';
import {
  useCreateDiet,
  useDietReminderFlag,
  useDiets,
  useUpdateDiet,
} from '@/hooks/queries/useDiets';
import { cn } from '@/lib/cn';
import { requestPermissions } from '@/lib/notifications';
import { petVoiceKey } from '@/lib/petVoice';
import { useSettingsStore } from '@/stores/useSettingsStore';

const IDS: FormScreenIds = {
  screen: 'diet-form-screen',
  scroll: 'diet-form-scroll',
  loading: 'diet-form-loading',
  notFound: 'diet-form-not-found',
  form: 'diet-form',
  error: 'diet-form-error',
  save: 'diet-save',
};

const blank = (): CreateDietPlanInput => ({
  foodName: '',
  portionAmount: 0,
  portionUnit: 'g',
  mealsPerDay: 1,
  times: ['08:00'],
  notes: null,
  active: true,
});

// #404 (regra 3/8): valor inicial de uma linha NOVA — começa em '08:00' e sobe de hora em hora
// até achar um horário ainda não usado. `times` exige valores únicos (schema `diet.ts`), então
// repetir o último horário criaria um erro que o tutor só veria depois de tocar em "salvar" —
// evitável de graça aqui, sem precisar reimplementar a checagem de unicidade do schema.
function nextDefaultTime(existing: string[]): string {
  for (let hour = 8; hour < 8 + 24; hour++) {
    const candidate = `${String(hour % 24).padStart(2, '0')}:00`;
    if (!existing.includes(candidate)) return candidate;
  }
  return existing[0] ?? '08:00';
}

type FieldErrors = Partial<Record<'foodName' | 'portionAmount' | 'times' | 'notes', string>>;

// #404 (regra 8): `times` e `mealsPerDay` só são a mesma informação vista de dois jeitos —
// `mealsPerDay` NUNCA é um campo próprio na UI, é sempre `times.length`. `EditableKey` exclui as
// duas chaves do setter genérico de PROPÓSITO: isso não é convenção de código, é o TypeScript
// recusando compilar um `set('mealsPerDay', ...)` ou `set('times', ...)` que pudesse dessincronizar
// os dois — a única porta pra mudar `times` é `setTimes`, que sempre escreve as duas juntas.
type EditableKey = Exclude<keyof CreateDietPlanInput, 'times' | 'mealsPerDay'>;

// #404 (regra 1, decisão do Paulo de 26/07/2026 — PUSH, e o canon foi emendado junto):
// o formulário do plano de alimentação é ROTA PRÓPRIA, empurrada dentro do stack da tab Saúde. A
// lista (`/diets`) volta a ser só lista, e o gesto de sair daqui é o "voltar" nativo.
//
// Como o dado atravessa: só `petId` e `id` viajam por params, e o plano sai do MESMO cache do React
// Query que a lista já preencheu (`useDiets`). Não há caminho de VOLTA a construir: as mutações
// invalidam a lista (`useDiets.ts`, `onSuccess`), então ela já está atualizada no "voltar".
//
// A RUGA desta tela: metade da semente não é o plano. O interruptor de lembretes vem de uma leitura
// de DISCO (`hasDietReminders`), e era o `edit()` da lista que fazia esse `await` antes de mostrar o
// formulário. Ela composta com a regra 4 assim: a leitura virou query (`useDietReminderFlag`), e o
// portão abaixo espera as DUAS metades — plano e interruptor — antes de montar o formulário. Semear
// o interruptor por `useEffect` depois de montar seria pior aqui do que num campo de texto: o tutor
// que liga o lembrete e é sobrescrito não vê nada errado na tela, e descobre pela dose que não foi
// lembrada.
export function DietPlanFormScreen() {
  const { t } = useTranslation();
  const { petId = '', id } = useLocalSearchParams<{ petId?: string; id?: string }>();
  const diets = useDiets(petId);
  const plan = id ? diets.data?.find((row) => row.id === id) : undefined;
  const reminderFlag = useDietReminderFlag(id);

  return (
    <FormSeedGate
      ids={IDS}
      seeded={!id || (Boolean(plan) && !reminderFlag.isPending)}
      loading={diets.isLoading || reminderFlag.isPending}
      message={t('diets.error')}
    >
      <DietPlanForm
        petId={petId}
        plan={plan ?? null}
        // Leitura de disco que falha devolve `false` (`hasDietReminders` engole a exceção), e um
        // `undefined` que escape da query cai no mesmo lugar: "sem lembrete" é o padrão seguro.
        remindersEnabled={reminderFlag.data ?? false}
      />
    </FormSeedGate>
  );
}

function DietPlanForm({
  petId,
  plan,
  remindersEnabled: initialRemindersEnabled,
}: {
  petId: string;
  plan: DietPlan | null;
  remindersEnabled: boolean;
}) {
  const { t } = useTranslation();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  const create = useCreateDiet(petId);
  const update = useUpdateDiet(petId);
  const [form, setForm] = useState<CreateDietPlanInput>(() => {
    if (!plan) return blank();
    const { id: _id, petId: _petId, createdAt: _createdAt, updatedAt: _updatedAt, ...input } = plan;
    return input;
  });
  const [portion, setPortion] = useState(plan ? String(plan.portionAmount) : '');
  const [remindersEnabled, setRemindersEnabled] = useState(initialRemindersEnabled);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const set = <K extends EditableKey>(key: K, value: CreateDietPlanInput[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };
  // Único ponto de mutação de `times` — escreve `mealsPerDay` JUNTO, sempre. Nenhum outro lugar
  // no arquivo toca em `times` ou `mealsPerDay` fora daqui (a exclusão de tipo em `EditableKey`
  // barra isso em `set`).
  const setTimes = (nextTimes: string[]) => {
    setForm((current) => ({ ...current, times: nextTimes, mealsPerDay: nextTimes.length }));
    setFieldErrors((prev) => ({ ...prev, times: undefined }));
  };
  const addTime = () => {
    if (form.times.length >= MEALS_PER_DAY_MAX) return;
    setTimes([...form.times, nextDefaultTime(form.times)]);
  };
  const removeTime = (index: number) => {
    if (form.times.length <= MEALS_PER_DAY_MIN) return;
    setTimes(form.times.filter((_, i) => i !== index));
  };
  const updateTime = (index: number, value: string) => {
    setTimes(form.times.map((time, i) => (i === index ? value : time)));
  };

  const save = async () => {
    const input: CreateDietPlanInput = {
      ...form,
      portionAmount: Number(portion.replace(',', '.')),
    };
    // #404 (regra 8, mesmo espírito do piloto): valida contra o MESMO schema Zod que a API usa.
    // `times.length !== mealsPerDay` nunca é o issue reportado aqui — a UI já torna esse estado
    // impossível (setTimes escreve as duas chaves juntas); o que sobra pra `times` reportar é
    // unicidade (dois horários iguais).
    const parsed = createDietPlanSchema.safeParse(input);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === 'foodName' || key === 'portionAmount' || key === 'times' || key === 'notes') && !next[key]) {
          next[key] = t(`diets.validation.${key}`);
        }
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    const reminder = {
      enabled: remindersEnabled,
      title: t(petVoiceKey('diets.reminderTitle', petVoiceEnabled)),
      body: t(petVoiceKey('diets.reminderBody', petVoiceEnabled), {
        food: parsed.data.foodName,
        amount: parsed.data.portionAmount,
        unit: t(`diets.units.${parsed.data.portionUnit}`),
      }),
    };
    if (plan) await update.mutateAsync({ id: plan.id, input: parsed.data, reminder });
    else await create.mutateAsync({ input: parsed.data, reminder });
    router.back();
  };

  return (
    <FormLayout
      ids={IDS}
      systemError={create.error || update.error ? t('diets.error') : null}
      saving={create.isPending || update.isPending}
      saveDisabled={!form.foodName.trim() || !portion.trim()}
      onSave={save}
    >
      <TextField
        testID="diet-food-input"
        label={t('diets.foodName')}
        value={form.foodName}
        onChangeText={(value) => set('foodName', value)}
        autoCapitalize="words"
        maxLength={DIET_FOOD_NAME_MAX_LENGTH}
        placeholder={t('diets.foodPlaceholder')}
        error={fieldErrors.foodName}
      />

      <TextField
        testID="diet-portion-input"
        label={t('diets.portion')}
        value={portion}
        onChangeText={(value) => {
          setPortion(value);
          setFieldErrors((prev) => ({ ...prev, portionAmount: undefined }));
        }}
        keyboardType="decimal-pad"
        placeholder={t('diets.portionPlaceholder')}
        error={fieldErrors.portionAmount}
      />

      <View className="flex-row gap-2">
        {(['g', 'ml', 'unit'] as PortionUnit[]).map((unit) => (
          <Pressable
            key={unit}
            testID={`diet-unit-${unit}`}
            accessibilityRole="button"
            accessibilityState={{ selected: form.portionUnit === unit }}
            accessibilityLabel={t(`diets.units.${unit}`)}
            onPress={() => set('portionUnit', unit)}
            className={cn(
              'flex-1 rounded-card border py-3',
              form.portionUnit === unit ? 'border-primary bg-primary/10' : 'border-border bg-card'
            )}
          >
            <Text className="text-center">{t(`diets.units.${unit}`)}</Text>
          </Pressable>
        ))}
      </View>

      {/* #404 (regra 3/8): a lista de linhas É o número de refeições — não existe um campo
          separado de "quantas refeições por dia". Adicionar/remover linha muda `mealsPerDay`
          (via `setTimes`), então os dois nunca divergem: não há como o tutor produzir um
          estado que o schema rejeitaria por `times.length !== mealsPerDay`. */}
      <FormField label={t('diets.times')} testID="diet-times-section">
        {form.times.map((time, index) => (
          <View key={index} className="flex-row items-center gap-2">
            <View className="flex-1">
              <TimeField
                testID={`diet-time-${index}`}
                label={t('diets.mealTime', { index: index + 1 })}
                value={time}
                onChange={(value) => updateTime(index, value)}
              />
            </View>
            {form.times.length > MEALS_PER_DAY_MIN ? (
              <Button
                testID={`diet-time-remove-${index}`}
                variant="ghost"
                icon="trash"
                title={t('diets.removeTime', { index: index + 1 })}
                onPress={() => removeTime(index)}
              />
            ) : null}
          </View>
        ))}
        <FieldError testID="diet-times-error" message={fieldErrors.times} />
        {form.times.length < MEALS_PER_DAY_MAX ? (
          <Button
            testID="diet-time-add"
            variant="secondary"
            icon="plus"
            title={t('diets.addTime')}
            onPress={addTime}
          />
        ) : null}
      </FormField>

      <TextField
        testID="diet-notes-input"
        label={t('diets.notes')}
        value={form.notes ?? ''}
        onChangeText={(value) => set('notes', value.trim() ? value : null)}
        multiline
        maxLength={DIET_NOTES_MAX_LENGTH}
        error={fieldErrors.notes}
      />

      <View className="flex-row items-center justify-between">
        <Text className="flex-1">{t('diets.reminders')}</Text>
        <Switch
          testID="diet-reminders-toggle"
          accessibilityLabel={t('diets.reminders')}
          value={remindersEnabled}
          onValueChange={(enabled) => {
            if (!enabled) setRemindersEnabled(false);
            else void requestPermissions().then(setRemindersEnabled);
          }}
          trackColor={{ false: colors.muted, true: colors.mint }}
          thumbColor={colors.card}
        />
      </View>
    </FormLayout>
  );
}
