import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsNumber, IsOptional, IsIn } from 'class-validator'
import { Type } from 'class-transformer'

export class CreateBookmarkDto {
  @ApiProperty({ example: 'food_drink', enum: ['food_drink', 'eat_out', 'recipe'] })
  @IsString()
  @IsIn(['food_drink', 'eat_out', 'recipe'])
  type: string

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsNumber()
  reference_id: number
}

export class QueryBookmarkDto {
  @ApiPropertyOptional({ example: 'food_drink', enum: ['food_drink', 'eat_out', 'recipe'] })
  @IsOptional()
  @IsString()
  @IsIn(['food_drink', 'eat_out', 'recipe'])
  type?: string
}