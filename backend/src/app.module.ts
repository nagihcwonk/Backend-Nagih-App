import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { OpenaiModule } from './openai/openai.module';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from 'prisma/prisma.module';
import { OnboardingModule } from './onboarding/onboarding.module';
import { TastePaletteModule } from './taste-palette/taste-palette.module';
import { FirebaseModule } from './firebase/firebase.module';
import { EatOutModule } from './eat-out/eat-out.module';
import { RestaurantModule } from './restaurant/restaurant.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    OpenaiModule,
    AuthModule,
    OnboardingModule,
    TastePaletteModule,
    FirebaseModule,
    EatOutModule,
    RestaurantModule
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
