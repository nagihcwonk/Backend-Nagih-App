import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsBoolean, IsOptional } from 'class-validator'

export class ToggleLikeDto {
  @ApiProperty({ example: 'abc123-uuid-here', description: 'UUID eat out' })
  @IsString()
  eat_out_uuid: string

  @ApiProperty({ example: true, description: 'true = like, false = unlike' })
  @IsBoolean()
  is_liked: boolean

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