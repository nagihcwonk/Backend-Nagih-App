import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsOptional, IsIn, IsUUID } from 'class-validator'

export class CreateBookmarkDto {
  @ApiProperty({ example: 'eat_out_restaurant', enum: ['eat_out_restaurant', 'recipe', 'food_drink'] })
  @IsString()
  @IsIn(['eat_out_restaurant', 'recipe', 'food_drink'])
  type: string

  @ApiPropertyOptional({ description: 'UUID eat out (untuk type eat_out_restaurant)' })
  @IsOptional()
  @IsUUID()
  eat_out_uuid?: string

  @ApiPropertyOptional({ description: 'UUID restaurant (untuk type eat_out_restaurant)' })
  @IsOptional()
  @IsUUID()
  restaurant_uuid?: string

  @ApiPropertyOptional({ description: 'UUID reference (untuk recipe / food_drink)' })
  @IsOptional()
  @IsUUID()
  reference_uuid?: string
}

export class QueryBookmarkDto {
  @ApiPropertyOptional({ example: 'eat_out_restaurant', enum: ['eat_out_restaurant', 'recipe', 'food_drink'] })
  @IsOptional()
  @IsString()
  @IsIn(['eat_out_restaurant', 'recipe', 'food_drink'])
  type?: string
}