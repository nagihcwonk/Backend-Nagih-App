import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UseGuards,
} from '@nestjs/common'
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger'
import { IsString, IsIn, IsOptional, IsNotEmpty } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ImageGenerationService } from './image-generation.service'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'

// ─── DTO ────────────────────────────────────────────────────────────────────

export class GenerateImageDto {
  @ApiProperty({
    description: 'Nama makanan atau minuman yang ingin di-generate imagenya',
    example: 'Nasi Goreng Spesial',
  })
  @IsString()
  @IsNotEmpty()
  item_name: string

  @ApiPropertyOptional({
    description: 'Kategori item',
    enum: ['food', 'drink', 'dessert'],
    default: 'food',
    example: 'food',
  })
  @IsOptional()
  @IsIn(['food', 'drink', 'dessert'])
  category?: 'food' | 'drink' | 'dessert'
}

// ─── Response ────────────────────────────────────────────────────────────────

class GenerateImageResponseData {
  @ApiProperty({ example: 'uploads/food-drink/nasi-goreng-spesial-1234567890.png' })
  file_path: string

  @ApiProperty({ example: 'Nasi Goreng Spesial' })
  item_name: string

  @ApiProperty({ example: 'food' })
  category: string
}

class GenerateImageResponse {
  @ApiProperty({ example: 201 })
  status: number

  @ApiProperty({ example: 'Image berhasil di-generate' })
  message: string

  @ApiProperty({ type: GenerateImageResponseData })
  data: GenerateImageResponseData
}

// ─── Controller ──────────────────────────────────────────────────────────────

@ApiTags('Image Generation')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('image-generation')
export class ImageGenerationController {
  constructor(private readonly imageGenerationService: ImageGenerationService) {}

  @Post('generate')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Generate image makanan/minuman',
    description:
      'Generate image otomatis menggunakan DALL-E 2. ' +
      'Image akan didownload dan disimpan di folder uploads/food-drink/. ' +
      'Biaya per generate: ~$0.018 (512x512).',
  })
  @ApiBody({ type: GenerateImageDto })
  @ApiResponse({
    status: 201,
    description: 'Image berhasil di-generate dan disimpan',
    type: GenerateImageResponse,
  })
  @ApiResponse({
    status: 400,
    description: 'item_name tidak boleh kosong',
  })
  @ApiResponse({
    status: 500,
    description: 'Gagal generate image dari OpenAI',
  })
  async generate(@Body() dto: GenerateImageDto) {
    const { item_name, category = 'food' } = dto
   
    if (!item_name?.trim()) {
      throw new BadRequestException('item_name tidak boleh kosong')
    }
   
    const result = await this.imageGenerationService.generateImage(
      item_name.trim(),
      category,
    )
   
    return {
      status:   HttpStatus.CREATED,
      message:  'Image berhasil di-generate',
      data: {
        file_path:                 result.file_path,
        item_name,
        category,
        duration_generate_seconds: result.duration_generate_seconds,
        duration_save_seconds:     result.duration_save_seconds,
        duration_total_seconds:    result.duration_total_seconds,
      },
    }
  }
}