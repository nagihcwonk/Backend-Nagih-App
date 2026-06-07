import { PrismaClient } from '@generated/prisma/client'

export async function patchEatOutRating(prisma: PrismaClient) {
  console.log('\n🔧 Patch: Update rating eat out dari restaurant yang berelasi')
  console.log('━'.repeat(55))

  const eatOuts = await prisma.eatOut.findMany({
    where: { deleted_at: null },
    select: {
      id:           true,
      title:        true,
      rating:       true,
      restaurants: {
        include: {
          restaurant: {
            select: { rating: true }
          }
        }
      }
    }
  })

  console.log(`📋 Ditemukan ${eatOuts.length} eat out\n`)

  let updated = 0
  let skipped = 0
  let errors  = 0

  for (const eatOut of eatOuts) {
    try {
      const restaurants = eatOut.restaurants
        .map(r => r.restaurant)
        .filter(r => r.rating && r.rating > 0)

      if (restaurants.length === 0) {
        skipped++
        continue
      }

      const maxRating = Math.max(...restaurants.map(r => r.rating))

      if (eatOut.rating === maxRating) {
        skipped++
        continue
      }

      await prisma.eatOut.update({
        where: { id: eatOut.id },
        data:  { rating: maxRating },
      })

      console.log(`✅ "${eatOut.title}": ${eatOut.rating} → ${maxRating}`)
      updated++
    } catch (err: any) {
      console.log(`💥 Error "${eatOut.title}": ${err.message}`)
      errors++
    }
  }

  console.log('\n' + '━'.repeat(55))
  console.log(`✅ Updated : ${updated}`)
  console.log(`⏭️  Skipped : ${skipped}`)
  console.log(`💥 Errors  : ${errors}`)
  console.log('━'.repeat(55) + '\n')
}