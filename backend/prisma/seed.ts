import { PrismaClient } from '@generated/prisma/client'
import { PrismaMariaDb } from '@prisma/adapter-mariadb'
import { seedUsers } from './seeders/user.seeder'
import { seedRestaurants } from './seeders/restaurant.seeder'
import { seedEatOuts } from './seeders/eat-out.seeder'
import { seedHistory } from './seeders/history.seeder'

import * as dotenv from 'dotenv'
import { seedUsersOnboarding } from './seeders/onboarding.seeder'
import { seedDkiJakarta } from './seeders/dki-jakart.seeder'
import { seedEatOutRestaurantLink } from './seeders/eat-out-restaurant.seeder'
import { seedMissingPhotos } from './seeders/missing-photos.seeder'
import { seedTitleFriendly } from './seeders/title-friendly'
import { seedFoodDrink } from './seeders/Foodrinkseeder'
import { seedOpenHours } from './seeders/patch-open-hourse'
import { seedEatOutDescriptions } from './seeders/eat-out-description.seeder'
import { patchEatOutCategoryAndRestaurant } from './seeders/patch-eat-out-restaurant.seeder'
import { patchCookSelfImageUrl } from './seeders/cook-self-image-url.seeder'
import { patchEatOutRating } from './seeders/patch-eat-out-rating.seeder'
import { seedSystemSettings } from './seeders/system-setting.seeder'
dotenv.config()

const adapter = new PrismaMariaDb({
  host:            process.env.DATABASE_HOST,
  port:            Number(process.env.DATABASE_PORT),
  user:            process.env.DATABASE_USER,
  password:        process.env.DATABASE_PASSWORD,
  database:        process.env.DATABASE_NAME,
  connectionLimit: 10,
})

const prisma = new PrismaClient({ adapter })

async function main() {
  console.log('🌱 Mulai seeding...\n')

  // console.log('👤 Seeding users...')
  // await seedUsers(prisma)

  // console.log('🏪 Seeding restaurants...')
  // await seedRestaurants(prisma)

  // console.log('🍜 Seeding eat outs...')
  // await seedEatOuts(prisma)

  // console.log('🔗 Seeding eat out restaurants...')
  // await seedEatOutRestaurantLink(prisma)
  // await seedEatOutRestaurants(prisma)

  // console.log('📋 Seeding history & likes...')
  // await seedHistory(prisma)

  // console.log('🌱 Seeding users onboarding...')
  // await seedUsersOnboarding(prisma)
  
  // console.log('Seeding DKI Jakarta');
  // await seedDkiJakarta(prisma)

  // console.log('Seeding pexels')
  // await seedMissingPhotos(prisma)

  // console.log('Seeding title friendly');
  // await seedTitleFriendly(prisma)
  
  // console.log('Seeding food drink');
  // await seedFoodDrink(prisma);  

  // console.log('Patch open hourse');
  // await seedOpenHours(prisma);

  // console.log('patch eat out description')
  // await seedEatOutDescriptions(prisma);

  // console.log('patch eat out restaurant');
  // await patchEatOutCategoryAndRestaurant(prisma);

  // console.log('patch cook self image ulr');
  // await patchCookSelfImageUrl(prisma);


  // console.log('patch eat out rating');
  // await patchEatOutRating(prisma);

  console.log('⚙️ Seeding system settings...')
  await seedSystemSettings(prisma)
  
  

  console.log('\n✅ Seeding selesai!')
}

main()
  .catch((e) => {
    console.error('❌ Seeding gagal:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })