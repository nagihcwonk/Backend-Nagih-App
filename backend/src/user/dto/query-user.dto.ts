import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsOptional, IsInt, Min } from 'class-validator'
import { Type, Transform } from 'class-transformer'

export class QueryUserDto {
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

  @ApiPropertyOptional({ example: 'gibran' })
  @IsOptional()
  @IsString()
  search?: string

  @ApiPropertyOptional({ example: 'active', description: 'Filter by status: active | inactive | banned' })
  @IsOptional()
  @IsString()
  status?: string
}