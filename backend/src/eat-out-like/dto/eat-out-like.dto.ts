// eat-out-like.dto.ts
import { ApiProperty } from '@nestjs/swagger'
import { IsString, IsBoolean } from 'class-validator'

export class ToggleLikeDto {
  @ApiProperty({ example: 'abc123-uuid-here' })
  @IsString()
  eat_out_uuid: string

  @ApiProperty({ example: true, description: 'true = like, false = unlike' })
  @IsBoolean()
  is_liked: boolean
}