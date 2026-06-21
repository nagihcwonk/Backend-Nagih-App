import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsString } from 'class-validator'

export class AnalyzeImageDto {
  @ApiPropertyOptional({
    example: 'c3df6e12-5f6b-4c73-95b8-c1f6880c1c11',
    description: 'Session/thread chat. Kosong = buat thread baru, isi = lanjut thread lama.',
  })
  @IsOptional()
  @IsString()
  session_id?: string

  @ApiProperty({
    type:        'string',
    format:      'binary',
    description: 'Foto makanan yang ingin dianalisis (JPG, PNG, WEBP)',
  })
  image: Express.Multer.File
}
