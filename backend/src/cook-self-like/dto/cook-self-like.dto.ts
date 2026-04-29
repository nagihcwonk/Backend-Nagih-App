import { ApiProperty } from '@nestjs/swagger'
import { IsString, IsBoolean } from 'class-validator'

export class ToggleCookSelfLikeDto {
  @ApiProperty({ example: 'abc123-uuid', description: 'UUID recipe cook self' })
  @IsString()
  recipe_uuid: string

  @ApiProperty({ example: true, description: 'true = like, false = unlike' })
  @IsBoolean()
  is_liked: boolean
}