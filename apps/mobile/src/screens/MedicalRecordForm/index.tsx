import type {
  CreateMedicalRecordInput,
  MedicalAttachmentInput,
  MedicalRecord,
  MedicalRecordType,
} from '@nino/shared';
import {
  createMedicalRecordSchema,
  MEDICAL_RECORD_NOTES_MAX_LENGTH,
  MEDICAL_RECORD_TITLE_MAX_LENGTH,
} from '@nino/shared';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { FormField, FormLayout, FormSeedGate, type FormScreenIds } from '@/components/forms';
import { Banner, Button, DateField, Text, TextField } from '@/components/ui';
import {
  useCreateMedicalRecord,
  useMedicalRecords,
  useUpdateMedicalRecord,
} from '@/hooks/queries/useMedicalRecords';
import { cn } from '@/lib/cn';

const IDS: FormScreenIds = {
  screen: 'medical-record-screen',
  scroll: 'medical-record-scroll',
  loading: 'medical-record-loading',
  notFound: 'medical-record-not-found',
  form: 'medical-record-form',
  error: 'medical-record-error',
  save: 'medical-record-save',
};

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

// #404 (regra 2): `occurredAt` era `''` — placeholder legítimo pro TextInput livre que existia
// antes, mas o `DateField` (picker nativo) não representa "sem data": o widget do SO sempre
// mostra um dia. `today()` é o mesmo valor inicial que o piloto (WeightCurve) usa pelo mesmo
// motivo — consequência de trocar pra picker nativo, não uma escolha de UX nova.
const emptyForm: CreateMedicalRecordInput = {
  type: 'exam',
  title: '',
  occurredAt: today(),
  notes: null,
  attachments: [],
};

type FieldErrors = Partial<Record<'title' | 'occurredAt' | 'notes', string>>;

function selectionHaptic() {
  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
}

// #404 (regra 1, decisão do Paulo de 26/07/2026 — PUSH, e o canon foi emendado junto):
// o formulário de registro médico é ROTA PRÓPRIA, empurrada dentro do stack da tab Saúde. A lista
// (`/medical-history`) volta a ser só lista, e o gesto de sair daqui é o "voltar" nativo.
//
// Como o dado atravessa: só `petId` e `id` viajam por params. O registro em si é lido do MESMO
// cache do React Query que a lista já preencheu (`useMedicalRecords`), então não há segunda fonte
// de verdade nem cópia serializada que envelheça. E não há caminho de VOLTA a construir: as
// mutações invalidam a lista (`useMedicalRecords.ts`, `onSuccess`), então a lista já está
// atualizada quando o "voltar" a revela.
export function MedicalRecordFormScreen() {
  const { t } = useTranslation();
  const { petId = '', id } = useLocalSearchParams<{ petId?: string; id?: string }>();
  const list = useMedicalRecords(petId);
  const record = id ? list.data?.find((row) => row.id === id) : undefined;

  return (
    <FormSeedGate
      ids={IDS}
      seeded={!id || Boolean(record)}
      loading={list.isLoading}
      message={t('medicalHistory.error')}
    >
      <MedicalRecordForm petId={petId} record={record ?? null} />
    </FormSeedGate>
  );
}

function MedicalRecordForm({ petId, record }: { petId: string; record: MedicalRecord | null }) {
  const { t } = useTranslation();
  const create = useCreateMedicalRecord(petId);
  const update = useUpdateMedicalRecord(petId);
  const [form, setForm] = useState<CreateMedicalRecordInput>(() =>
    record
      ? {
          type: record.type,
          title: record.title,
          occurredAt: record.occurredAt,
          notes: record.notes,
          attachments: [],
        }
      : emptyForm
  );
  const [newPhoto, setNewPhoto] = useState<MedicalAttachmentInput | null>(null);
  const [pickerError, setPickerError] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const set = <K extends keyof CreateMedicalRecordInput>(
    key: K,
    value: CreateMedicalRecordInput[K]
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const pickPhoto = async () => {
    setPickerError(false);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setPickerError(true);
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.8,
      base64: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    const mimeType =
      asset.mimeType === 'image/png' || asset.mimeType === 'image/webp'
        ? asset.mimeType
        : 'image/jpeg';
    if (!asset.base64) {
      setPickerError(true);
      return;
    }
    const attachment: MedicalAttachmentInput = {
      name: asset.fileName ?? `medical-record.${mimeType.split('/')[1]}`,
      mimeType,
      dataUrl: `data:${mimeType};base64,${asset.base64}`,
    };
    setNewPhoto(attachment);
    set('attachments', [attachment]);
  };

  const pickFile = async () => {
    setPickerError(false);
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    const candidate = asset.mimeType ?? 'application/pdf';
    const mimeType: MedicalAttachmentInput['mimeType'] =
      candidate === 'image/jpeg' ||
      candidate === 'image/png' ||
      candidate === 'image/webp' ||
      candidate === 'application/pdf'
        ? candidate
        : 'application/pdf';
    try {
      const attachment: MedicalAttachmentInput = {
        name: asset.name,
        mimeType,
        dataUrl: `data:${mimeType};base64,${await new File(asset.uri).base64()}`,
      };
      setNewPhoto(attachment);
      set('attachments', [attachment]);
    } catch {
      setPickerError(true);
    }
  };

  const save = async () => {
    // #404 (regra 8): valida contra o MESMO schema Zod que a API usa, em vez de reimplementar
    // limite de caracteres na tela.
    const parsed = createMedicalRecordSchema.safeParse(form);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === 'title' || key === 'occurredAt' || key === 'notes') && !next[key]) {
          next[key] = t(`medicalHistory.validation.${key}`);
        }
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    if (record) {
      const { attachments, ...fields } = parsed.data;
      await update.mutateAsync({
        id: record.id,
        input: newPhoto ? { ...fields, attachments } : fields,
      });
    } else {
      await create.mutateAsync(parsed.data);
    }
    if (process.env.EXPO_OS === 'ios') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    router.back();
  };

  return (
    <FormLayout
      ids={IDS}
      systemError={create.error || update.error ? t('medicalHistory.error') : null}
      saving={create.isPending || update.isPending}
      saveDisabled={!form.title.trim() || !form.occurredAt}
      onSave={save}
    >
      <View className="flex-row gap-2">
        {(['exam', 'prescription', 'other'] as MedicalRecordType[]).map((type) => (
          <Pressable
            key={type}
            accessibilityRole="button"
            accessibilityState={{ selected: form.type === type }}
            accessibilityLabel={t(`medicalHistory.type.${type}`)}
            testID={`medical-record-type-${type}`}
            onPress={() => {
              selectionHaptic();
              set('type', type);
            }}
            className={cn(
              'flex-1 rounded-card border bg-card px-2 py-3',
              form.type === type ? 'border-primary' : 'border-border'
            )}
          >
            <Text className="text-center text-sm">{t(`medicalHistory.type.${type}`)}</Text>
          </Pressable>
        ))}
      </View>

      <TextField
        testID="medical-record-title-input"
        label={t('medicalHistory.recordTitle')}
        value={form.title}
        onChangeText={(value) => set('title', value)}
        autoCapitalize="words"
        maxLength={MEDICAL_RECORD_TITLE_MAX_LENGTH}
        error={fieldErrors.title}
      />

      <FormField label={t('medicalHistory.occurredAt')}>
        <DateField
          testID="medical-record-date-input"
          label={t('medicalHistory.occurredAt')}
          value={form.occurredAt}
          onChange={(value) => set('occurredAt', value)}
          error={fieldErrors.occurredAt}
        />
      </FormField>

      <TextField
        testID="medical-record-notes-input"
        label={t('medicalHistory.notes')}
        value={form.notes ?? ''}
        onChangeText={(value) => set('notes', value || null)}
        multiline
        maxLength={MEDICAL_RECORD_NOTES_MAX_LENGTH}
        error={fieldErrors.notes}
      />

      <Button
        variant="secondary"
        testID="medical-record-pick-photo"
        title={t(newPhoto ? 'medicalHistory.changePhoto' : 'medicalHistory.addPhoto')}
        onPress={() => void pickPhoto()}
      />
      <Button
        variant="secondary"
        testID="medical-record-pick-file"
        title={t('medicalHistory.addFile')}
        onPress={() => void pickFile()}
      />
      {newPhoto ? <Text>{newPhoto.name}</Text> : null}
      {pickerError ? (
        <Banner
          tone="error"
          testID="medical-record-picker-error"
          message={t('medicalHistory.photoError')}
        />
      ) : null}
    </FormLayout>
  );
}
