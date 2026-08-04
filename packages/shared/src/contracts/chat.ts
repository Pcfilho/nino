import { z } from 'zod';

export const DRPET_DISCLAIMER =
  'O Dr. Pet oferece orientação educativa e não substitui consulta veterinária. Não diagnostica nem prescreve tratamentos.';

export const chatRoleSchema = z.enum(['user', 'assistant']);
export const CHAT_MESSAGE_STATUSES = ['queued', 'processing', 'completed', 'failed'] as const;
export const chatMessageStatusSchema = z.enum(CHAT_MESSAGE_STATUSES);
export type ChatMessageStatus = z.infer<typeof chatMessageStatusSchema>;

export const sendChatMessageSchema = z.object({
  clientMessageId: z.uuid(),
  content: z.string().trim().min(1).max(4_000),
});
export type SendChatMessage = z.infer<typeof sendChatMessageSchema>;

export const chatMessageSchema = z.object({
  id: z.uuid(),
  turnId: z.uuid(),
  role: chatRoleSchema,
  content: z.string(),
  status: chatMessageStatusSchema,
  disclaimer: z.string().nullable(),
  promptVersion: z.string().nullable(),
  modelId: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatConversationSchema = z.object({
  id: z.uuid(),
  petId: z.uuid(),
  personaName: z.string().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ChatConversation = z.infer<typeof chatConversationSchema>;

export const chatConversationDetailSchema = chatConversationSchema.extend({
  messages: z.array(chatMessageSchema),
});
export type ChatConversationDetail = z.infer<typeof chatConversationDetailSchema>;
