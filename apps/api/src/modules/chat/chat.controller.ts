import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import {
  sendChatMessageSchema,
  type ChatConversation,
  type ChatConversationDetail,
  type ChatMessage,
} from '@nino/shared';
import { createZodDto } from 'nestjs-zod';

import { CurrentUserId } from '../../auth/current-user.decorator';
import { ChatService } from './chat.service';
import { ChatThrottleGuard } from './chat-throttle.guard';

class SendMessageDto extends createZodDto(sendChatMessageSchema) {}

@Controller('pets/:petId/chat/conversations')
export class ChatController {
  constructor(private readonly service: ChatService) {}

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
  ): Promise<ChatConversation> {
    const conversation = await this.service.createConversation(petId, userId);
    if (!conversation) throw new NotFoundException('pet not found');
    return conversation;
  }

  @Get()
  async list(@CurrentUserId() userId: string, @Param('petId') petId: string): Promise<ChatConversation[]> {
    const conversations = await this.service.listConversations(petId, userId);
    if (!conversations) throw new NotFoundException('pet not found');
    return conversations;
  }

  @Get(':conversationId')
  async get(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('conversationId') conversationId: string,
  ): Promise<ChatConversationDetail> {
    const conversation = await this.service.getConversation(petId, conversationId, userId);
    if (!conversation) throw new NotFoundException('conversation not found');
    return conversation;
  }

  @Post(':conversationId/messages')
  @HttpCode(202)
  @SkipThrottle({ generation: true })
  @UseGuards(ChatThrottleGuard)
  async send(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('conversationId') conversationId: string,
    @Body() dto: SendMessageDto,
  ): Promise<ChatMessage> {
    const message = await this.service.sendMessage(petId, conversationId, userId, sendChatMessageSchema.parse(dto));
    if (!message) throw new NotFoundException('conversation not found');
    return message;
  }
}
