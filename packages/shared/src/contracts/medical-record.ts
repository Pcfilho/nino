import { z } from 'zod';

export const MEDICAL_RECORD_TYPES = ['exam', 'prescription', 'other'] as const;
export const medicalRecordTypeSchema = z.enum(MEDICAL_RECORD_TYPES);
export type MedicalRecordType = z.infer<typeof medicalRecordTypeSchema>;

export const MEDICAL_ATTACHMENT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;
export const medicalAttachmentMimeTypeSchema = z.enum(MEDICAL_ATTACHMENT_MIME_TYPES);
export type MedicalAttachmentMimeType = z.infer<typeof medicalAttachmentMimeTypeSchema>;

export const MAX_MEDICAL_ATTACHMENTS = 5;
export const MAX_MEDICAL_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_MEDICAL_ATTACHMENT_DATA_URL_LENGTH =
  `data:application/pdf;base64,`.length + Math.ceil(MAX_MEDICAL_ATTACHMENT_BYTES / 3) * 4;

function base64ByteLength(dataUrl: string) {
  const encoded = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
  return (encoded.length / 4) * 3 - padding;
}

export const medicalAttachmentInputSchema = z
  .object({
    name: z.string().trim().min(1).max(255),
    mimeType: medicalAttachmentMimeTypeSchema,
    dataUrl: z.string().max(MAX_MEDICAL_ATTACHMENT_DATA_URL_LENGTH),
  })
  .superRefine(({ dataUrl, mimeType }, context) => {
    const prefix = `data:${mimeType};base64,`;
    if (!dataUrl.startsWith(prefix)) {
      context.addIssue({
        code: 'custom',
        path: ['dataUrl'],
        message: 'data URL must be base64 encoded and match mimeType',
      });
      return;
    }

    const encoded = dataUrl.slice(prefix.length);
    if (!encoded || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
      context.addIssue({
        code: 'custom',
        path: ['dataUrl'],
        message: 'invalid base64 data URL',
      });
      return;
    }

    const byteLength = base64ByteLength(dataUrl);
    if (byteLength > MAX_MEDICAL_ATTACHMENT_BYTES) {
      context.addIssue({
        code: 'custom',
        path: ['dataUrl'],
        message: 'attachment exceeds maximum size',
      });
    }
  });
export type MedicalAttachmentInput = z.infer<typeof medicalAttachmentInputSchema>;

const medicalAttachmentsInputSchema = z
  .array(medicalAttachmentInputSchema)
  .max(MAX_MEDICAL_ATTACHMENTS)
  .superRefine((attachments, context) => {
    const totalBytes = attachments.reduce(
      (total, attachment) => total + base64ByteLength(attachment.dataUrl),
      0
    );
    if (totalBytes > MAX_MEDICAL_ATTACHMENT_BYTES) {
      context.addIssue({
        code: 'custom',
        message: 'attachments exceed maximum total size',
      });
    }
  });

export const medicalAttachmentSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(255),
  mimeType: medicalAttachmentMimeTypeSchema,
  url: z.url(),
});
export type MedicalAttachment = z.infer<typeof medicalAttachmentSchema>;

// #404: mesma amarração schema↔UI do `WEIGHT_NOTES_MAX_LENGTH` (weight.ts) — a tela de
// histórico médico usa estas constantes no `maxLength` dos campos de texto, uma fonte só.
export const MEDICAL_RECORD_TITLE_MAX_LENGTH = 160;
export const MEDICAL_RECORD_NOTES_MAX_LENGTH = 2000;

const medicalRecordFieldsSchema = z.object({
  type: medicalRecordTypeSchema,
  title: z.string().trim().min(1).max(MEDICAL_RECORD_TITLE_MAX_LENGTH),
  occurredAt: z.iso.date(),
  notes: z.string().trim().max(MEDICAL_RECORD_NOTES_MAX_LENGTH).nullable(),
});

export const createMedicalRecordSchema = medicalRecordFieldsSchema.extend({
  notes: medicalRecordFieldsSchema.shape.notes.default(null),
  attachments: medicalAttachmentsInputSchema.default([]),
});
export type CreateMedicalRecord = z.infer<typeof createMedicalRecordSchema>;
export type CreateMedicalRecordInput = z.input<typeof createMedicalRecordSchema>;

// Keep PATCH fields explicit: `.partial()` over schemas with defaults injects omitted values.
export const updateMedicalRecordSchema = z
  .object({
    type: medicalRecordTypeSchema,
    title: z.string().trim().min(1).max(MEDICAL_RECORD_TITLE_MAX_LENGTH),
    occurredAt: z.iso.date(),
    notes: z.string().trim().max(MEDICAL_RECORD_NOTES_MAX_LENGTH).nullable(),
    attachments: medicalAttachmentsInputSchema,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'at least one field is required' });
export type UpdateMedicalRecord = z.infer<typeof updateMedicalRecordSchema>;

export const medicalRecordSchema = medicalRecordFieldsSchema.extend({
  id: z.uuid(),
  petId: z.uuid(),
  attachments: z.array(medicalAttachmentSchema).max(MAX_MEDICAL_ATTACHMENTS),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type MedicalRecord = z.infer<typeof medicalRecordSchema>;

export const medicalRecordCareEventSchema = z.object({
  type: z.literal('medical_record_saved'),
  petId: z.uuid(),
  medicalRecordId: z.uuid(),
  occurredAt: z.iso.datetime(),
});
export type MedicalRecordCareEvent = z.infer<typeof medicalRecordCareEventSchema>;
