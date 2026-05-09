import { PrismaClient } from '@generated/prisma/client'

export async function seedEatOutRestaurantLink(prisma: PrismaClient) {
  console.log('   → Linking eat_outs dengan restaurants berdasarkan category...')

  let linked   = 0
  let skipped  = 0
  let noMatch  = 0

  // Ambil semua EatOut yang aktif
  const eatOuts = await prisma.eatOut.findMany({
    where: { deleted_at: null },
    select: {
      id:       true,
      title:    true,
      category: true,
    },
  })

  for (const eatOut of eatOuts) {
    const keywords = eatOut.category.toLowerCase().trim().split(' ')

    // Prioritas 1: match full category
    let restaurants = await prisma.restaurant.findMany({
      where: {
        deleted_at: null,
        name: { contains: eatOut.category },
      },
      select: { id: true, name: true },
    })

    // Prioritas 2: match per keyword
    if (restaurants.length === 0) {
      for (const keyword of keywords) {
        if (keyword.length < 3) continue

        const found = await prisma.restaurant.findMany({
          where: {
            deleted_at: null,
            name: { contains: keyword },
          },
          select: { id: true, name: true },
        })

        restaurants = [...restaurants, ...found]
      }

      // Deduplicate
      const seen = new Set<bigint>()
      restaurants = restaurants.filter(r => {
        if (seen.has(r.id)) return false
        seen.add(r.id)
        return true
      })
    }

    // Prioritas 3 (fallback): kalau tidak ada match sama sekali,
    // ambil 3 restaurant random dari DB
    if (restaurants.length === 0) {
      const fallback = await prisma.restaurant.findMany({
        where:   { deleted_at: null },
        take:    3,
        orderBy: { rating: 'desc' }, // ambil yang rating-nya tertinggi
        select:  { id: true, name: true },
      })

      if (fallback.length === 0) {
        console.log(`   ⚠️  Tidak ada restaurant sama sekali di DB: ${eatOut.title}`)
        noMatch++
        continue
      }

      restaurants = fallback
      console.log(`   ℹ️  Fallback untuk: ${eatOut.title} (${eatOut.category})`)
    }

    // Link restaurant ke EatOut
    for (const restaurant of restaurants) {
      const existing = await prisma.eatOutRestaurant.findUnique({
        where: {
          eat_out_id_restaurant_id: {
            eat_out_id:    eatOut.id,
            restaurant_id: restaurant.id,
          },
        },
      })

      if (existing) {
        skipped++
        continue
      }

      await prisma.eatOutRestaurant.create({
        data: {
          eat_out_id:    eatOut.id,
          restaurant_id: restaurant.id,
        },
      })

      linked++
    }
  }

  console.log(`   ✓ ${linked} relasi baru berhasil dibuat`)
  console.log(`   ✓ ${skipped} relasi sudah ada (skip)`)
  console.log(`   ✓ ${noMatch} eat_out tidak ada restaurant di DB sama sekali`)
}