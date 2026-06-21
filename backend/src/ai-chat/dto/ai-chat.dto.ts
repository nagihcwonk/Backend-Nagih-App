import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsInt, IsOptional, IsString, Min } from 'class-validator'

export class SendMessageDto {
  @ApiProperty({
    example:     'Sarankan makanan segar',
    description: 'Pesan dari user',
  })
  @IsString()
  message: string

  @ApiPropertyOptional({
    description: 'Konfirmasi generate: "yes" | "no" (untuk pending_action)',
    example:     'yes',
  })
  @IsOptional()
  @IsString()
  confirm?: string

  @ApiPropertyOptional({
    description: 'Pending action dari response sebelumnya',
  })
  @IsOptional()
  pending_action?: any

  @ApiPropertyOptional({
    example: 'c3df6e12-5f6b-4c73-95b8-c1f6880c1c11',
    description: 'Session/thread chat. Kosong = buat thread baru, isi = lanjut thread lama.',
  })
  @IsOptional()
  @IsString()
  session_id?: string

  @ApiPropertyOptional({ example: -6.2088, description: 'Latitude user (untuk carikan tempat)' })
  @IsOptional()
  lat?: number

  @ApiPropertyOptional({ example: 106.8456, description: 'Longitude user' })
  @IsOptional()
  long?: number
}

export class AnalyzeImageDto {
  @ApiProperty({
    type:        'string',
    format:      'binary',
    description: 'Foto makanan yang ingin dianalisis (JPG, PNG, WEBP)',
  })
  image: Express.Multer.File
}

export class AiChatHistoryQueryDto {
  @ApiPropertyOptional({ example: 1, description: 'Halaman riwayat chat' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1

  @ApiPropertyOptional({ example: 10, description: 'Jumlah item per halaman' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 10

  @ApiPropertyOptional({
    example: 'resep',
    description: 'Cari berdasarkan isi pesan atau intent chat',
  })
  @IsOptional()
  @IsString()
  search?: string

  @ApiPropertyOptional({
    example: 'c3df6e12-5f6b-4c73-95b8-c1f6880c1c11',
    description: 'Session/thread chat tertentu',
  })
  @IsOptional()
  @IsString()
  session_id?: string
}
