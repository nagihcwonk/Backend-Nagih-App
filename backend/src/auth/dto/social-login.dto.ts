import { ApiProperty } from '@nestjs/swagger'
import { IsString, IsIn } from 'class-validator'

export class SocialLoginDto {
  @ApiProperty({
    description: 'Firebase ID Token dari mobile app setelah login Google/Apple',
    example: 'eyJhbGciOiJSUzI1NiIs...',
  })
  @IsString()
  id_token: string

  @ApiProperty({
    enum: ['google', 'apple', 'email'],
    example: 'google',
  })
  @IsIn(['google', 'apple', 'email'])
  provider: 'google' | 'apple' | 'email'
}