import { Controller, Post, Body, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import type { Response } from 'express';
import { OpenaiService } from './openai.service';
import { ChatDto, ChatHistoryDto } from './dto/chat.dto';

@ApiTags('AI')
@Controller('ai')
export class OpenaiController {
  constructor(private readonly openaiService: OpenaiService) {}

  @Post('chat')
  @ApiOperation({ summary: 'Chat biasa', description: 'Kirim prompt ke OpenAI' })
  @ApiBody({ type: ChatDto })
  @ApiResponse({
    status: 201,
    description: 'Berhasil',
    schema: { example: { reply: 'NestJS adalah...' } },
  })
  async chat(@Body() body: ChatDto) {
    const result = await this.openaiService.chat(body.prompt);
    return { reply: result };
  }

  @Post('chat-history')
  @ApiOperation({ summary: 'Chat dengan history', description: 'Kirim array messages' })
  @ApiBody({ type: ChatHistoryDto })
  @ApiResponse({
    status: 201,
    description: 'Berhasil',
    schema: { example: { reply: 'Halo! Ada yang bisa saya bantu?' } },
  })
  async chatWithHistory(@Body() body: ChatHistoryDto) {
    const result = await this.openaiService.chatWithHistory(body.messages);
    return { reply: result };
  }

  @Post('chat-stream')
  @ApiOperation({ summary: 'Chat streaming (SSE)', description: 'Respons bertahap via SSE' })
  @ApiBody({ type: ChatDto })
  @ApiResponse({ status: 201, description: 'Stream berhasil' })
  async chatStream(@Body() body: ChatDto, @Res() res: Response) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    await this.openaiService.chatStream(body.prompt, (chunk) => {
      res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
    });

    res.write('data: [DONE]\n\n');
    res.end();
  }
}