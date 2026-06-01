import { Controller, Post, Body, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody, ApiExcludeEndpoint } from '@nestjs/swagger';
import type { Response } from 'express';
import { OpenaiService } from './openai.service';
import { ChatDto, ChatHistoryDto } from './dto/chat.dto';
import { GenerateImageDto } from './dto/generate-image.dto';

@ApiTags('AI')
@Controller('ai')
export class OpenaiController {
  constructor(private readonly openaiService: OpenaiService) {}

  @Post('chat')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Chat biasa', description: 'Kirim prompt ke OpenAI' })
  // @ApiBody({ type: ChatDto })
  // @ApiResponse({
  //   status: 201,
  //   description: 'Berhasil',
  //   schema: { example: { reply: 'NestJS adalah...' } },
  // })
  async chat(@Body() body: ChatDto) {
    const result = await this.openaiService.chat(body.prompt);
    return { reply: result };
  }

  @Post('chat-history')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Chat dengan history', description: 'Kirim array messages' })
  // @ApiBody({ type: ChatHistoryDto })
  // @ApiResponse({
  //   status: 201,
  //   description: 'Berhasil',
  //   schema: { example: { reply: 'Halo! Ada yang bisa saya bantu?' } },
  // })
  async chatWithHistory(@Body() body: ChatHistoryDto) {
    const result = await this.openaiService.chatWithHistory(body.messages);
    return { reply: result };
  }

  @Post('chat-stream')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Chat streaming (SSE)', description: 'Respons bertahap via SSE' })
  // @ApiBody({ type: ChatDto })
  // @ApiResponse({ status: 201, description: 'Stream berhasil' })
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

  // @Post('generate-image')
  // @ApiExcludeEndpoint()
  // @ApiOperation({
  //   summary: 'Generate gambar menggunakan DALL-E 3',
  //   description: 'Generate gambar dari prompt lalu otomatis disimpan ke server. URL lokal tidak expire.',
  // })
  // @ApiBody({ type: GenerateImageDto })
  // @ApiResponse({
  //   status: 201,
  //   description: 'Gambar berhasil dibuat dan disimpan',
  //   schema: {
  //     example: {
  //       image_url: '/uploads/generated/1744123456789-123456.png',
  //       openai_url: 'https://oaidalleapiprodscus.blob.core.windows.net/...',
  //       prompt: 'Soto Betawi lezat dengan kuah santan',
  //       duration_generate_seconds: 14.23,
  //       duration_download_seconds: 1.87,
  //       duration_total_seconds: 16.10,
  //       model: 'dall-e-3',
  //       generated_at: '2026-04-12T07:00:00.000Z'
  //     }
  //   }
  // })
  // generateImage(@Body() dto: GenerateImageDto) {
  //   return this.openaiService.generateImage(dto.prompt)
  // }
}