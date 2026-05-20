import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsOptional, IsIn, IsUUID } from 'class-validator'

export class CreateBookmarkDto {
  @ApiProperty({ example: 'food_drink', enum: ['food_drink', 'eat_out', 'recipe'] })
  @IsString()
  @IsIn(['food_drink', 'eat_out', 'recipe'])
  type: string

  @ApiProperty({ example: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' })
  @IsUUID()
  reference_uuid: string
}

export class QueryBookmarkDto {
  @ApiPropertyOptional({ example: 'food_drink', enum: ['food_drink', 'eat_out', 'recipe'] })
  @IsOptional()
  @IsString()
  @IsIn(['food_drink', 'eat_out', 'recipe'])
  type?: string
}