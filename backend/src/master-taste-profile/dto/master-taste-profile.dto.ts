import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger'
import { IsString, IsNumber, IsOptional, IsBoolean, Min, Max, IsArray } from 'class-validator'
import { Type } from 'class-transformer'

export class CreateMasterTasteProfileDto {
  @ApiProperty({ example: 'Pecinta Pedas Gurih' })
  @IsString()
  name: string

  @ApiPropertyOptional({ example: 'Profil untuk user yang suka pedas dan gurih tinggi' })
  @IsOptional()
  @IsString()
  description?: string

  @ApiProperty({ example: 8, description: 'Nilai pedas 0-10' })
  @Type(() => Number)
  @IsNumber()
  @Min(0) @Max(10)
  spicy: number

  @ApiProperty({ example: 9 })
  @Type(() => Number)
  @IsNumber()
  @Min(0) @Max(10)
  savory: number

  @ApiProperty({ example: 7 })
  @Type(() => Number)
  @IsNumber()
  @Min(0) @Max(10)
  bear_fruit: number

  @ApiProperty({ example: 3 })
  @Type(() => Number)
  @IsNumber()
  @Min(0) @Max(10)
  sweet: number

  @ApiProperty({ example: 5 })
  @Type(() => Number)
  @IsNumber()
  @Min(0) @Max(10)
  strong_odor: number

  @ApiPropertyOptional({ example: 2.0, description: 'Toleransi range matching (±)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  tolerance?: number = 2.0

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean = true

  @ApiPropertyOptional({ example: [] })
  @IsOptional()
  @IsArray()
  recommendations?: any[]
}

export class UpdateMasterTasteProfileDto extends PartialType(CreateMasterTasteProfileDto) {}

export class QueryMasterTasteProfileDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  page?: number = 1

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @Type(() => Number)
  limit?: number = 10

  @ApiPropertyOptional({ example: 'pedas' })
  @IsOptional()
  @IsString()
  search?: string

  @ApiPropertyOptional({ example: 'manual', enum: ['manual', 'ai_generated'] })
  @IsOptional()
  @IsString()
  source?: string
}