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
import { EatOutLikeModule } from './eat-out-like/eat-out-like.module';
import { EatOutHistoryModule } from './eat-out-history/eat-out-history.module';
import { FoodInsightModule } from './food-insight/food-insight.module';
import { UserModule } from './user/user.module';
import { ScheduleModule } from '@nestjs/schedule';
import { TasteProfileModule } from './taste-profile/taste-profile.module';
import { GooglePlacesModule } from './google-places/google-places.module';
import { MailModule } from './mail/mail.module';
import { OtpModule } from './otp/otp.module';
import { MasterTasteProfileModule } from './master-taste-profile/master-taste-profile.module';
import { CookSelfModule } from './cook-self/cook-self.module';
import { CookSelfLikeModule } from './cook-self-like/cook-self-like.module';
import { CookSelfHistoryModule } from './cook-self-history/cook-self-history.module';
import { AiChatModule } from './ai-chat/ai-chat.module';
import { PexelsModule } from './pexels/pexels.module';
import { FoodDrinkModule } from './food-drink/food-drink.module';
import { BookmarkModule } from './bookmark/bookmark.module';
import { HistoryModule } from './history/history.module';
import { ExploreModule } from './explore/explore.module';
import { MasterRecipeModule } from './master-recipe/master-recipe.module';
import { ImageGenerationModule } from './image-generation/image-generation.module';
import { FeedbackModule } from './feedback/feedback.module';
import { OpenaiOnboardingModule } from './openai-onboarding/openai-onboarding.module';
import { RestaurantGeneratorModule } from './restaurant-generator/restaurant-generator.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    OpenaiModule,
    AuthModule,
    OnboardingModule,
    TastePaletteModule,
    FirebaseModule,
    EatOutModule,
    RestaurantModule,
    EatOutLikeModule,
    EatOutHistoryModule,
    FoodInsightModule,
    UserModule,
    TasteProfileModule,
    GooglePlacesModule,
    MailModule,
    OtpModule,
    MasterTasteProfileModule,
    CookSelfModule,
    CookSelfLikeModule,
    CookSelfHistoryModule,
    AiChatModule,
    PexelsModule,
    FoodDrinkModule,
    BookmarkModule,
    HistoryModule,
    ExploreModule,
    MasterRecipeModule,
    ImageGenerationModule,
    FeedbackModule,
    OpenaiOnboardingModule,
    RestaurantGeneratorModule
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
