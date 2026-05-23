import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsString } from 'class-validator'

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