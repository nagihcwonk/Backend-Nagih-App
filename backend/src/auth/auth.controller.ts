import { Controller, Post, Body, UseGuards, Get } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger'
import { AuthService } from './auth.service'
import { RegisterDto } from './dto/register.dto'
import { LoginDto } from './dto/login.dto'
import { SocialLoginDto } from './dto/social-login.dto'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { RefreshTokenGuard } from '@/common/guards/refresh-token.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('social-login')
  socialLogin(@Body() dto: SocialLoginDto) {
    return this.authService.socialLogin(dto)
  }

  @Post('register')
  @ApiOperation({ summary: 'Register user baru' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto)
  }

  @Post('login')
  @ApiOperation({ summary: 'Login' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto)
  }

  @Post('refresh')
  @ApiBearerAuth('JWT-auth')
  @UseGuards(RefreshTokenGuard)
  @ApiOperation({ summary: 'Refresh access token' })
  refresh(@CurrentUser() user: any) {
    return this.authService.refresh(user.sub, user.refreshToken)
  }

  @Post('logout')
  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout' })
  logout(@CurrentUser('id') userId: number) {
    return this.authService.logout(userId)
  }

  @Get('me')
  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user' })
  me(@CurrentUser('id') userId: number) {
    return this.authService.me(userId)
  }
}