import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsOptional, IsInt, Min } from 'class-validator'
import { Type } from 'class-transformer'

export class RecordCookSelfHistoryDto {
  @ApiProperty({ example: 'abc123-uuid', description: 'UUID recipe' })
  @IsString()
  recipe_uuid: string

  @ApiProperty({
    example: 'view',
    description: 'Aksi user',
    enum: ['view', 'like', 'unlike', 'cook_done'],
  })
  @IsString()
  action: string
}

export class QueryCookSelfHistoryDto {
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

  @ApiPropertyOptional({ enum: ['view', 'like', 'unlike', 'cook_done'] })
  @IsOptional()
  @IsString()
  action?: string

  @ApiPropertyOptional({ enum: ['today', 'week', 'month'] })
  @IsOptional()
  @IsString()
  period?: string
}