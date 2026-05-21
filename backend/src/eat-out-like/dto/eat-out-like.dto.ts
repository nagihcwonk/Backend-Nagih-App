import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsString, IsOptional, IsUUID } from 'class-validator'

export class ToggleLikeDto {
  @ApiProperty({ example: '4daa0d2d-ac55-4940-978d-49897270b9ba' })
  @IsUUID()
  eat_out_uuid: string

  @ApiProperty({ example: true })
  @IsBoolean()
  is_liked: boolean

  @ApiPropertyOptional({ example: 'eat_out', enum: ['eat_out', 'taste_profile'] })
  @IsOptional()
  @IsString()
  mode?: string

  @ApiPropertyOptional({ description: 'UUID eat_out_restaurant yang dipilih user' })
  @IsOptional()
  @IsUUID()
  eat_out_restaurant_uuid?: string
}