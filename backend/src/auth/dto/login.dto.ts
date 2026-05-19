import { ApiProperty } from '@nestjs/swagger'
import { IsEmail, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator'

export class LoginDto {
  @ApiProperty({ example: 'admin@nagih.tech' })
  @IsEmail()
  @IsNotEmpty()
  email: string

  @ApiProperty({ example: 'Admin Nagih' })
  @IsString()
  @IsOptional()
  name: string | null

  @ApiProperty({ example: 'password123' })
  @IsNotEmpty()
  @MinLength(6)
  password: string
}