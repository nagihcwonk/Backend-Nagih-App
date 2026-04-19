import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger'
import { IsString, IsOptional, IsEmail, IsBoolean, MinLength } from 'class-validator'

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Gibran Rakabuming' })
  @IsOptional()
  @IsString()
  name?: string

  @ApiPropertyOptional({ example: 'gibran@nagih.tech' })
  @IsOptional()
  @IsEmail()
  email?: string

  @ApiPropertyOptional({ example: 'active', description: 'Status: active | inactive | banned' })
  @IsOptional()
  @IsString()
  status?: string
}

export class UpdateUserStatusDto {
  @ApiProperty({ example: 'active', description: 'Status: active | inactive | banned' })
  @IsString()
  status: string
}

export class ChangePasswordDto {
  @ApiProperty({ example: 'oldpassword123' })
  @IsString()
  old_password: string

  @ApiProperty({ example: 'newpassword123' })
  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter' })
  new_password: string

  @ApiProperty({ example: 'newpassword123' })
  @IsString()
  confirm_password: string
}