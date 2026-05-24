import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsOptional, IsNumber, IsObject, IsArray, Min, Max } from 'class-validator'
import { Type, Transform } from 'class-transformer'

// Helper: parse JSON string jadi object/array kalau dikirim via FormData
const parseJson = (fallback: any) =>
  Transform(({ value }) => {
    if (typeof value === 'string') {
      try { return JSON.parse(value) } catch { return fallback }
    }
    return value ?? fallback
  })

export class QueryMasterRecipeDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional() @Type(() => Number) @IsNumber() page?: number

  @ApiPropertyOptional({ example: 10 })
  @IsOptional() @Type(() => Number) @IsNumber() limit?: number

  @ApiPropertyOptional({ example: 'nasi goreng' })
  @IsOptional() @IsString() search?: string
}

export class QueryUserRecipeDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional() @Type(() => Number) @IsNumber() page?: number

  @ApiPropertyOptional({ example: 10 })
  @IsOptional() @Type(() => Number) @IsNumber() limit?: number

  @ApiPropertyOptional({ example: 'somay' })
  @IsOptional() @IsString() search?: string

  @ApiPropertyOptional({ example: 1, description: 'Filter by user ID' })
  @IsOptional() @Type(() => Number) @IsNumber() user_id?: number
}

export class CreateMasterRecipeDto {
  @ApiProperty({ example: 'Nasi Goreng' })
  @IsString() title: string

  @ApiPropertyOptional()
  @IsOptional() @parseJson({}) @IsObject() category?: object

  @ApiPropertyOptional()
  @IsOptional() @IsString() description?: string

  @ApiPropertyOptional()
  @IsOptional() @IsString() image_url?: string

  @ApiPropertyOptional()
  @IsOptional() @parseJson({}) @IsObject() meta?: object

  @ApiPropertyOptional()
  @IsOptional() @parseJson([]) @IsArray() ingredients?: any[]

  @ApiPropertyOptional()
  @IsOptional() @parseJson([]) @IsArray() steps?: any[]

  @ApiPropertyOptional()
  @IsOptional() @parseJson({}) @IsObject() flavour?: object

  @ApiPropertyOptional({ example: 4.5 })
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(5) rating?: number

  @ApiPropertyOptional({ example: 'manual' })
  @IsOptional() @IsString() source?: string
}

export class UpdateMasterRecipeDto extends CreateMasterRecipeDto {}