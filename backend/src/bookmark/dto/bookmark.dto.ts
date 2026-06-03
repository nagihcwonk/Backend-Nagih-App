import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsOptional, IsIn, IsUUID, IsNumber } from 'class-validator'
import { Type } from 'class-transformer'

export class CreateBookmarkDto {
  @ApiProperty({ example: 'eat_out_restaurant', enum: ['eat_out_restaurant', 'recipe', 'food_drink'] })
  @IsString()
  @IsIn(['eat_out_restaurant', 'recipe', 'food_drink'])
  type: string

  @ApiPropertyOptional({ description: 'UUID eat out (untuk type eat_out_restaurant)' })
  @IsOptional()
  @IsUUID()
  eat_out_uuid?: string

  @ApiPropertyOptional({ description: 'UUID restaurant (untuk type eat_out_restaurant)' })
  @IsOptional()
  @IsUUID()
  restaurant_uuid?: string

  @ApiPropertyOptional({ description: 'UUID reference (untuk recipe / food_drink)' })
  @IsOptional()
  @IsUUID()
  reference_uuid?: string
}

export class QueryBookmarkDto {
  @ApiPropertyOptional({ example: 'eat_out_restaurant', enum: ['eat_out_restaurant', 'recipe', 'food_drink'] })
  @IsOptional()
  @IsString()
  @IsIn(['eat_out_restaurant', 'recipe', 'food_drink'])
  type?: string

  @ApiPropertyOptional({
    description: 'Filter sumber bookmark: ai = resep, rekomendasi = eat out, all = semua',
    enum: ['all', 'ai', 'rekomendasi'],
    default: 'all',
  })
  @IsOptional()
  @IsString()
  @IsIn(['all', 'ai', 'rekomendasi'])
  source?: 'all' | 'ai' | 'rekomendasi'

  @ApiPropertyOptional({ example: -6.2088 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lat?: number

  @ApiPropertyOptional({ example: 106.8456 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  long?: number

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  page?: number

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number
}