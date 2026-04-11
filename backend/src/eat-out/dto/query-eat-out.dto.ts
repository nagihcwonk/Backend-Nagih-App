import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsBoolean, IsOptional, IsInt, Min } from 'class-validator'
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
}