import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsString, IsIn, IsInt, IsNumber, Min } from 'class-validator'
import { Type } from 'class-transformer'

export class QueryUnifiedHistoryDto {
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

  @ApiPropertyOptional({ enum: ['today', 'week', 'month'] })
  @IsOptional()
  @IsString()
  @IsIn(['today', 'week', 'month'])
  period?: string

  @ApiPropertyOptional({ enum: ['eat_out', 'recipe', 'all'], example: 'all' })
  @IsOptional()
  @IsString()
  @IsIn(['eat_out', 'recipe', 'all'])
  type?: string = 'all'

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
}