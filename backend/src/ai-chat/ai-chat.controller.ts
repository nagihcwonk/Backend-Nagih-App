import { Controller, Post, Get, Body, Query, Param, UseGuards, UseInterceptors, BadRequestException, UploadedFile } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiConsumes, ApiBody } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { AiChatService } from './ai-chat.service'
import { SendMessageDto } from './dto/ai-chat.dto'
import { FileInterceptor } from '@nestjs/platform-express'
import { memoryStorage } from 'multer'
import { AnalyzeImageDto } from './dto/anaylze-image.dto'

@ApiTags('AI Chat')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('ai-chat')
export class AiChatController {
  constructor(private readonly service: AiChatService) {}

  @Post('send')
  @ApiOperation({
    summary: 'Kirim pesan ke AI Chat',
    description: `
      Intent otomatis terdeteksi:
      - Saran makanan/minuman → cari di DB, kalau tidak ada tanya mau generate
      - Carikan tempat → DB Restaurant + Google Places
      - Resep/masak → n8n webhook
      - General → AI response
    `,
  })
  sendMessage(
    @CurrentUser('id') userId: number,
    @Body() dto: SendMessageDto,
  ) {
    return this.service.sendMessage(userId, dto)
  }

  @Get('history/:sessionId')
  @ApiOperation({ summary: 'Get riwayat chat per session' })
  @ApiParam({ name: 'sessionId' })
  getHistory(
    @CurrentUser('id') userId: number,
    @Param('sessionId') sessionId: string,
  ) {
    return this.service.getHistory(userId, sessionId)
  }

  @Post('analyze-image')
  @ApiOperation({
    summary:     'Analisis foto makanan & generate resep',
    description: 'Upload foto makanan, AI akan mendeteksi nama makanan dan menghasilkan resep lengkap beserta langkah memasaknya.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: AnalyzeImageDto })
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits:  { fileSize: 10 * 1024 * 1024 }, // max 10MB
      fileFilter: (_req, file, cb) => {
        const allowed = ['image/jpeg', 'image/png', 'image/webp']
        if (!allowed.includes(file.mimetype)) {
          return cb(new BadRequestException('Format gambar tidak didukung. Gunakan JPG, PNG, atau WEBP.'), false)
        }
        cb(null, true)
      },
    }),
  )
  analyzeImage(
    @CurrentUser('id') userId: number,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: AnalyzeImageDto,
  ) {
    if (!file) throw new BadRequestException('File gambar wajib diupload.')
    return this.service.analyzeImage(userId, file, dto.session_id)
  }

  @Get('sessions')
  @ApiOperation({ summary: 'Get semua session chat user' })
  getSessions(@CurrentUser('id') userId: number) {
    return this.service.getSessions(userId)
  }

  @Get('suggested-prompts')
  @ApiOperation({ summary: 'Get suggested prompts untuk ditampilkan di UI' })
  getSuggestedPrompts() {
    return {
      message: 'Suggested prompts',
      data:    this.service.suggestedPrompts,
    }
  }
}