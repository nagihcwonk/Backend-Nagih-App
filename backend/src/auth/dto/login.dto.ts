import { ApiProperty } from '@nestjs/swagger'
import { IsEmail, IsNotEmpty, MinLength } from 'class-validator'

export class LoginDto {
  @ApiProperty({ example: 'admin@nagih.tech' })
  @IsEmail()
  @IsNotEmpty()
  email: string

  @ApiProperty({ example: 'Admin Nagih' })
  @IsNotEmpty()
  @MinLength(3)
  name: string

  @ApiProperty({ example: 'password123' })
  @IsNotEmpty()
  @MinLength(6)
  password: string
}