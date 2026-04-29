import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsOptional, IsInt, Min } from 'class-validator'
import { Type } from 'class-transformer'

export class RecordHistoryDto {
  @ApiProperty({ example: 'abc123-uuid-here', description: 'UUID eat out' })
  @IsString()
  eat_out_uuid: string

  @ApiProperty({
    example: 'view',
    description: 'Aksi user',
    enum: ['view', 'like', 'unlike', 'recommend'],
  })
  @IsString()
  action: string

  @ApiPropertyOptional({
    example: 'eat_out',
    description: 'Mode interaksi',
    enum: ['eat_out', 'taste_profile'],
    default: 'eat_out',
  })
  @IsOptional()
  @IsString()
  mode?: string = 'eat_out'
}

export class QueryHistoryDto {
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

  @ApiPropertyOptional({
    example: 'like',
    enum: ['view', 'like', 'unlike', 'recommend'],
  })
  @IsOptional()
  @IsString()
  action?: string

  @ApiPropertyOptional({
    example: 'week',
    enum: ['today', 'week', 'month'],
  })
  @IsOptional()
  @IsString()
  period?: string

  @ApiPropertyOptional({
    example: 'eat_out',
    enum: ['eat_out', 'taste_profile'],
  })
  @IsOptional()
  @IsString()
  mode?: string
}