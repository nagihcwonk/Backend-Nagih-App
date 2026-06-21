import { Controller, Post, Get, Body, UseGuards, UseInterceptors, BadRequestException, UploadedFile, Query } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiConsumes, ApiBody, ApiExcludeEndpoint } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { AiChatService } from './ai-chat.service'
import { AiChatHistoryQueryDto, SendMessageDto } from './dto/ai-chat.dto'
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

  @Get('history')
  @ApiOperation({ summary: 'Get daftar thread riwayat chat user per tanggal' })
  getHistory(
    @CurrentUser('id') userId: number,
    @Query() query: AiChatHistoryQueryDto,
  ) {
    return this.service.getHistory(userId, query)
  }

  @Get('history/thread')
  @ApiOperation({ summary: 'Get detail isi chat dari thread tertentu' })
  getThreadHistory(
    @CurrentUser('id') userId: number,
    @Query() query: AiChatHistoryQueryDto,
  ) {
    return this.service.getThreadHistory(userId, query)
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
      limits:  { fileSize: 10 * 1024 * 1024 },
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
    @Body() dto: AnalyzeImageDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('File gambar wajib diupload.')
    return this.service.analyzeImage(userId, file, dto.session_id)
  }

  @Get('sessions')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Get semua session chat user' })
  getSessions(@CurrentUser('id') userId: number) {
    return this.service.getSessions(userId)
  }

  @Get('suggested-prompts')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Get suggested prompts untuk ditampilkan di UI' })
  getSuggestedPrompts() {
    return {
      message: 'Suggested prompts',
      data:    this.service.suggestedPrompts,
    }
  }
}
