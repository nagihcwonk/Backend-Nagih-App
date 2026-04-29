import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { AuthService } from './auth.service'
import { AuthController } from './auth.controller'
import { JwtStrategy } from '@/common/strategies/jwt.strategy'
import { RefreshTokenStrategy } from '@/common/strategies/refresh-token.strategy'
import { FirebaseModule } from '@/firebase/firebase.module'
import { OtpModule } from '@/otp/otp.module'
import { MailModule } from '@/mail/mail.module'

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: (config: ConfigService) => ({
        secret: config.get('JWT_SECRET'),
        signOptions: { expiresIn: '7d' },
      }),
      inject: [ConfigService],
    }), 
    FirebaseModule,
    OtpModule,
    MailModule
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, RefreshTokenStrategy],
})
export class AuthModule {}