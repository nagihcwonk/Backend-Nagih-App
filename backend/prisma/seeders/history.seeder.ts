import { PrismaClient } from '@generated/prisma/client'

export async function seedHistory(prisma: PrismaClient) {
  const user = await prisma.user.findFirst({
    where: { email: 'gibran@nagih.tech' }
  })

  if (!user) {
    console.log('   ⚠ User gibran tidak ditemukan, skip history')
    return
  }

  const eatOuts = await prisma.eatOut.findMany({
    where: { deleted_at: null },
    take: 6,
  })

  if (eatOuts.length === 0) {
    console.log('   ⚠ Tidak ada eat out, skip history')
    return
  }

  // Seed likes
  const likedEatOuts = eatOuts.slice(0, 4) // like 4 makanan pertama
  for (const eatOut of likedEatOuts) {
    const existing = await prisma.eatOutLike.findUnique({
      where: {
        user_id_eat_out_id_mode: {
          user_id: user.id,
          eat_out_id: eatOut.id,
          mode:       'eat_out', 
        }
      }
    })

    if (!existing) {
      await prisma.eatOutLike.create({
        data: {
          user_id: user.id,
          eat_out_id: eatOut.id,
          is_liked: true,
        }
      })
    }
  }

  // Seed history dengan berbagai aksi dan waktu
  const actions = ['view', 'recommend', 'like', 'view', 'recommend', 'unlike']
  const daysAgo = [0, 0, 1, 1, 2, 3, 4, 5, 6]

  let historyCount = 0
  for (let i = 0; i < eatOuts.length; i++) {
    const eatOut   = eatOuts[i]
    const action   = actions[i % actions.length]
    const dayAgo   = daysAgo[i % daysAgo.length]
    const date     = new Date()
    date.setDate(date.getDate() - dayAgo)

    await prisma.eatOutHistory.create({
      data: {
        user_id:    user.id,
        eat_out_id: eatOut.id,
        action,
        created_at: date,
      }
    })
    historyCount++
  }

  // Tambah beberapa history untuk hari ini
  for (const eatOut of eatOuts.slice(0, 3)) {
    await prisma.eatOutHistory.create({
      data: {
        user_id:    user.id,
        eat_out_id: eatOut.id,
        action:     'view',
      }
    })
    historyCount++
  }

  console.log(`   ✓ ${likedEatOuts.length} likes seeded`)
  console.log(`   ✓ ${historyCount} histories seeded`)
}