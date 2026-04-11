import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger'
import {
  IsString, IsNumber, IsBoolean, IsOptional,
  IsArray, IsInt, Min, Max
} from 'class-validator'
import { Type, Transform } from 'class-transformer'

export class CreateEatOutDto {
  @ApiProperty({ example: 'Soto Betawi Campur Spesial' })
  @IsString()
  title: string

  @ApiProperty({ example: 'Soto Betawi hangat dan gurih' })
  @IsString()
  title_friendly: string

  @ApiPropertyOptional({ example: 'Kuah santan dengan daging sapi empuk.' })
  @IsOptional()
  @IsString()
  description?: string

  @ApiProperty({ example: 'Sup - Koffier Betawi' })
  @IsString()
  category: string

  @ApiProperty({ example: 'comfort' })
  @IsString()
  type_mood: string

  @ApiProperty({ example: 35000 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  price: number

  @ApiProperty({ example: 4.8 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  rating: number

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  is_halal?: boolean

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  is_near?: boolean

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  is_top_rating?: boolean

  @ApiProperty({ example: 8.5 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  score_pedas: number

  @ApiProperty({ example: 7.0 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  score_gurih: number

  @ApiProperty({ example: 9.0 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  score_berkuah: number

  @ApiProperty({ example: 3.0 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  score_manis: number

  @ApiProperty({ example: 5.0 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  score_toleransi_aroma: number

  @ApiPropertyOptional({ example: ['uuid-1', 'uuid-2'], description: 'Array of restaurant UUIDs' })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'string') return [value]
    return value
  })
  @IsArray()
  @IsString({ each: true })
  restaurantIds?: string[] // pakai UUID string
}

export class UpdateEatOutDto extends PartialType(CreateEatOutDto) {}

export class FilterEatOutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  type_mood?: string

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  is_halal?: boolean

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  is_near?: boolean

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  is_top_rating?: boolean

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string
}