import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsBoolean, IsOptional, IsInt, Min, IsNumber } from 'class-validator'
import { Type, Transform } from 'class-transformer'

export class QueryEatOutDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 10

  @ApiPropertyOptional({ example: 'soto' })
  @IsOptional()
  @IsString()
  search?: string

  @ApiPropertyOptional({ example: 'comfort' })
  @IsOptional()
  @IsString()
  type_mood?: string

  @ApiPropertyOptional({ example: 'Sup' })
  @IsOptional()
  @IsString()
  category?: string

  @ApiPropertyOptional({ example: 25000, description: 'Harga minimum' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  min_price?: number

  @ApiPropertyOptional({ example: 100000, description: 'Harga maksimum' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  max_price?: number

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  is_halal?: boolean

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  is_near?: boolean

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  is_top_rating?: boolean

  @ApiPropertyOptional({ example: -6.2146, description: 'Latitude user' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lat?: number

  @ApiPropertyOptional({ example: 106.8451, description: 'Longitude user' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  long?: number
}