import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ConversationsService } from './conversations.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { UpdateConversationDto } from './dto/update-conversation.dto';

/** 会话 / 消息接口：/api/v1/conversations/*（均需登录） */
@Controller('v1/conversations')
@UseGuards(JwtAuthGuard)
export class ConversationsController {
  constructor(private readonly conversationsService: ConversationsService) {}

  @Get()
  list(
    @Req() req: Request,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ): Promise<unknown> {
    const userId = (req.user as { userId: string }).userId;
    return this.conversationsService.list(userId, cursor, limit ? parseInt(limit, 10) : undefined);
  }

  @Post()
  create(@Req() req: Request, @Body() dto: CreateConversationDto): Promise<unknown> {
    const userId = (req.user as { userId: string }).userId;
    return this.conversationsService.create(userId, dto);
  }

  @Get(':id')
  detail(@Req() req: Request, @Param('id') id: string, @Query('cursor') cursor?: string): Promise<unknown> {
    const userId = (req.user as { userId: string }).userId;
    return this.conversationsService.detail(userId, id, cursor);
  }

  @Patch(':id')
  update(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateConversationDto): Promise<unknown> {
    const userId = (req.user as { userId: string }).userId;
    return this.conversationsService.update(userId, id, dto);
  }

  @Delete(':id')
  remove(@Req() req: Request, @Param('id') id: string): Promise<unknown> {
    const userId = (req.user as { userId: string }).userId;
    return this.conversationsService.remove(userId, id);
  }
}
