import type { CreatePetProfile, PetProfile, Species } from '@nino/shared';
import {
  createPetProfileSchema,
  PET_BASE_COLOR_MAX_LENGTH,
  PET_BREED_MAX_LENGTH,
  PET_NAME_MAX_LENGTH,
} from '@nino/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Switch, View } from 'react-native';

import { FormField, FormLayout, FormSeedGate, type FormScreenIds } from '@/components/forms';
import { SFSymbol, Text, TextField } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { useCreatePetProfile, usePetProfile, useUpdatePetProfile } from '@/hooks/queries/usePetProfile';
import { trackWithSession } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { approximateAgeFromBirthdate, approximateBirthdateFromAge } from '@/lib/pets/birthdate';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

const IDS: FormScreenIds = {
  screen: 'pet-profile-form-screen',
  scroll: 'pet-profile-form-scroll',
  loading: 'pet-profile-form-loading',
  notFound: 'pet-profile-form-error',
  form: 'pet-profile-form',
  error: 'pet-profile-error',
  save: 'pet-profile-save',
};

type FormState = CreatePetProfile;

type FieldErrors = Partial<
  Record<'name' | 'breed' | 'baseColor' | 'birthdate' | 'approximateAge', string>
>;

function initialForm(seed: { name: string; species: Species | null }): FormState {
  return {
    name: seed.name,
    species: seed.species ?? 'dog',
    sizeCategory: null,
    breed: null,
    baseColor: null,
    birthdate: null,
    birthdateIsEstimated: false,
    sex: null,
    neutered: null,
    photoUri: null,
    avatarUri: null,
  };
}

function profileToForm(profile: PetProfile): FormState {
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...form } = profile;
  return form;
}

export function PetProfileFormScreen() {
  const { t } = useTranslation();
  const profile = usePetProfile();

  return (
    <FormSeedGate
      ids={IDS}
      seeded={!profile.isLoading && !profile.error}
      loading={profile.isLoading}
      message={t('petProfile.error')}
    >
      <PetProfileForm profile={profile.data ?? null} />
    </FormSeedGate>
  );
}

function PetProfileForm({ profile }: { profile: PetProfile | null }) {
  const { t } = useTranslation();
  const petName = useOnboardingStore((state) => state.petName);
  const species = useOnboardingStore((state) => state.species);
  const create = useCreatePetProfile();
  const update = useUpdatePetProfile();
  const [form, setForm] = useState<FormState>(() =>
    profile ? profileToForm(profile) : initialForm({ name: petName, species })
  );
  const [approximateAge, setApproximateAge] = useState(() =>
    profile?.birthdateIsEstimated && profile.birthdate
      ? String(approximateAgeFromBirthdate(profile.birthdate))
      : ''
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const error = create.error ?? update.error;
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };
  const save = async () => {
    const age = Number.parseInt(approximateAge, 10);
    if (
      form.birthdateIsEstimated &&
      (!approximateAge.trim() || !Number.isFinite(age) || age < 0 || age > 50)
    ) {
      setFieldErrors((prev) => ({
        ...prev,
        approximateAge: t('petProfile.validation.approximateAge'),
      }));
      return;
    }
    const input =
      form.birthdateIsEstimated && Number.isFinite(age)
        ? { ...form, birthdate: approximateBirthdateFromAge(age) }
        : form;
    const parsed = createPetProfileSchema.safeParse(input);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (
          (key === 'name' || key === 'breed' || key === 'baseColor' || key === 'birthdate') &&
          !next[key]
        ) {
          next[key] = t(`petProfile.validation.${key}`);
        }
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    if (profile) await update.mutateAsync({ id: profile.id, input: parsed.data });
    else await create.mutateAsync(parsed.data);
    router.back();
  };

  return (
    <FormLayout
      ids={IDS}
      systemError={error ? t('petProfile.error') : null}
      saving={create.isPending || update.isPending}
      saveDisabled={!form.name.trim()}
      onSave={save}
    >
      <TextField
        testID="pet-profile-name-input"
        label={t('petProfile.name')}
        value={form.name}
        onChangeText={(value) => set('name', value)}
        placeholder={t('petProfile.namePlaceholder')}
        autoCapitalize="words"
        maxLength={PET_NAME_MAX_LENGTH}
        error={fieldErrors.name}
      />

      <FormField label={t('petProfile.species.label')}>
        <View className="flex-row gap-3">
          {(['dog', 'cat'] as const).map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={t(`petProfile.species.${option}`)}
              accessibilityState={{ selected: form.species === option }}
              testID={`pet-profile-species-${option}`}
              onPress={() => set('species', option)}
              className={cn(
                'flex-1 items-center rounded-card border bg-card py-4',
                form.species === option ? 'border-primary' : 'border-border'
              )}
            >
              <Text className="font-semibold">{t(`petProfile.species.${option}`)}</Text>
            </Pressable>
          ))}
        </View>
      </FormField>

      <View className="gap-2">
        <TextField
          testID="pet-profile-breed-input"
          label={t('petProfile.breed')}
          value={form.breed ?? ''}
          onChangeText={(value) => set('breed', value.trim() ? value : null)}
          placeholder={t('petProfile.breedPlaceholder')}
          autoCapitalize="words"
          maxLength={PET_BREED_MAX_LENGTH}
          error={fieldErrors.breed}
        />
        <Pressable
          accessibilityRole="button"
          testID="pet-profile-breed-unknown"
          onPress={() => set('breed', t('petProfile.unknownBreedValue'))}
          className="self-start rounded-full border border-border bg-card px-4 py-2"
        >
          <Text>{t('petProfile.unknownBreed')}</Text>
        </Pressable>
      </View>

      <FormField
        label={t('petProfile.size.label')}
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('petProfile.size.referenceCta')}
            testID="pet-profile-size-help"
            onPress={() => {
              trackWithSession('pet_size_reference_cta_tapped', { source: 'pet_profile' });
              router.push({
                pathname: '/size-reference',
                params: { species: form.species },
              });
            }}
            className="rounded-full border border-border bg-card px-4 py-2"
          >
            <SFSymbol
              name="questionmark.circle"
              size={16}
              color={colors.foreground}
              fallback={<Text>{t('petProfile.size.referenceGlyph')}</Text>}
            />
          </Pressable>
        }
      >
        <View className="flex-row gap-2">
          {(['small', 'medium', 'large'] as const).map((size) => (
            <Pressable
              key={size}
              accessibilityRole="button"
              accessibilityState={{ selected: form.sizeCategory === size }}
              accessibilityLabel={t(`petProfile.size.${size}`)}
              testID={`pet-profile-size-${size}`}
              onPress={() => set('sizeCategory', size)}
              className={cn(
                'flex-1 items-center rounded-card border bg-card py-4',
                form.sizeCategory === size ? 'border-primary' : 'border-border'
              )}
            >
              <Text>{t(`petProfile.size.${size}`)}</Text>
            </Pressable>
          ))}
        </View>
      </FormField>

      <TextField
        testID="pet-profile-color-input"
        label={t('petProfile.baseColor')}
        value={form.baseColor ?? ''}
        onChangeText={(value) => set('baseColor', value.trim() ? value : null)}
        placeholder={t('petProfile.colorPlaceholder')}
        maxLength={PET_BASE_COLOR_MAX_LENGTH}
        error={fieldErrors.baseColor}
      />

      <View className="gap-2">
        {form.birthdateIsEstimated ? (
          <TextField
            testID="pet-profile-age-input"
            label={t('petProfile.birthdate')}
            accessibilityLabel={t('petProfile.agePlaceholder')}
            value={approximateAge}
            onChangeText={(value) => {
              setApproximateAge(value);
              setFieldErrors((prev) => ({ ...prev, approximateAge: undefined }));
            }}
            placeholder={t('petProfile.agePlaceholder')}
            keyboardType="number-pad"
            error={fieldErrors.approximateAge}
          />
        ) : (
          <TextField
            testID="pet-profile-birthdate-input"
            label={t('petProfile.birthdate')}
            value={form.birthdate ?? ''}
            onChangeText={(value) => set('birthdate', value.trim() ? value : null)}
            placeholder={t('petProfile.birthdatePlaceholder')}
            keyboardType="numbers-and-punctuation"
            error={fieldErrors.birthdate}
          />
        )}
        <Toggle
          testID="pet-profile-estimated-toggle"
          label={t('petProfile.estimated')}
          value={form.birthdateIsEstimated}
          onValueChange={(value) => set('birthdateIsEstimated', value)}
        />
      </View>

      <FormField label={t('petProfile.sex.label')}>
        <View className="flex-row gap-3">
          {(['m', 'f'] as const).map((sex) => (
            <Pressable
              key={sex}
              accessibilityRole="button"
              accessibilityState={{ selected: form.sex === sex }}
              testID={`pet-profile-sex-${sex}`}
              onPress={() => set('sex', form.sex === sex ? null : sex)}
              className={cn(
                'flex-1 items-center rounded-card border bg-card py-4',
                form.sex === sex ? 'border-primary' : 'border-border'
              )}
            >
              <Text>{t(`petProfile.sex.${sex}`)}</Text>
            </Pressable>
          ))}
        </View>
      </FormField>

      <FormField label={t('petProfile.neutered')}>
        <View className="flex-row gap-2">
          {([true, false, null] as const).map((value) => {
            const key = value === null ? 'unknown' : value ? 'yes' : 'no';
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: form.neutered === value }}
                testID={`pet-profile-neutered-${key}`}
                onPress={() => set('neutered', value)}
                className={cn(
                  'flex-1 items-center rounded-card border bg-card py-4',
                  form.neutered === value ? 'border-primary' : 'border-border'
                )}
              >
                <Text>{t(`petProfile.answers.${key}`)}</Text>
              </Pressable>
            );
          })}
        </View>
      </FormField>

      <FormField label={t('petProfile.avatarUri')}>
        <Text className="text-muted-foreground" testID="pet-profile-avatar-note">
          {t('petProfile.avatarFromCartoon')}
        </Text>
      </FormField>
    </FormLayout>
  );
}

function Toggle({
  testID,
  label,
  value,
  onValueChange,
}: {
  testID: string;
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <View className="flex-row items-center justify-between rounded-card border border-border bg-card px-4 py-3">
      <Text className="flex-1 pr-4">{label}</Text>
      <Switch
        testID={testID}
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.muted, true: colors.mint }}
        thumbColor={colors.card}
      />
    </View>
  );
}
