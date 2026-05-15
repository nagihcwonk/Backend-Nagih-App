import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsString } from 'class-validator'

export class AnalyzeImageDto {
  @ApiProperty({
    type:        'string',
    format:      'binary',
    description: 'Foto makanan yang ingin dianalisis (JPG, PNG, WEBP)',
  })
  image: Express.Multer.File

  @ApiPropertyOptional({
    description: 'Session ID (opsional, akan dibuat otomatis jika tidak ada)',
    example:     'chat-1-abc123',
  })
  @IsOptional()
  @IsString()
  session_id?: string
}