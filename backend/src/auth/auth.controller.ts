import { Controller, Post, Body, UseGuards, Get, Req } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiBearerAuth, ApiBody, ApiExcludeEndpoint } from '@nestjs/swagger'
import { IsEmail, IsString, Length } from 'class-validator'
import { ApiProperty } from '@nestjs/swagger'
import { AuthService } from './auth.service'
import { RegisterDto } from './dto/register.dto'
import { LoginDto } from './dto/login.dto'
import { SocialLoginDto } from './dto/social-login.dto'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'

export class VerifyOtpDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string

  @ApiProperty({ example: '1234', description: '4 digit OTP dari email' })
  @IsString()
  @Length(4, 4, { message: 'OTP harus 4 digit' })
  code: string
}

export class ResendOtpDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Register → Kirim OTP ke email' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto)
  }

  @Post('verify-otp')
  @ApiOperation({ summary: 'Verifikasi OTP → Aktifkan akun + auto login' })
  @ApiBody({ type: VerifyOtpDto })
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto.email, dto.code)
  }

  @Post('resend-otp')
  @ApiOperation({ summary: 'Kirim ulang OTP ke email' })
  @ApiBody({ type: ResendOtpDto })
  resendOtp(@Body() dto: ResendOtpDto) {
    return this.authService.resendOtp(dto.email)
  }

  @Post('login')
  @ApiOperation({ summary: 'Login dengan email + password' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto)
  }

  @Post('social-login')
  @ApiOperation({ summary: 'Login dengan Google/Apple (Firebase)' })
  socialLogin(@Body() dto: SocialLoginDto) {
    return this.authService.socialLogin(dto)
  }

  @Post('refresh')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Refresh access token' })
  refresh(@Req() req: any) {
    return this.authService.refresh(req.user.id, req.user.refreshToken)
  }

  @Post('logout')
  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Logout' })
  logout(@Req() req: any) {
    return this.authService.logout(req.user.id)
  }

  @Get('me')
  @ApiExcludeEndpoint()
  // @ApiBearerAuth('JWT-auth')
  // @UseGuards(JwtAuthGuard)
  // @ApiOperation({ summary: 'Get data user yang sedang login' })
  me(@Req() req: any) {
    return this.authService.me(req.user.id)
  }
}