import { PrismaClient } from '@generated/prisma/client'

export async function seedEatOutRestaurants(prisma: PrismaClient) {
  // Ambil semua eat out dan restaurant
  const eatOuts     = await prisma.eatOut.findMany({ where: { deleted_at: null } })
  const restaurants = await prisma.restaurant.findMany({ where: { deleted_at: null } })

  if (eatOuts.length === 0 || restaurants.length === 0) {
    console.log('   ⚠ Tidak ada eat out atau restaurant, skip relasi')
    return
  }

  // Map nama ke id untuk mudah referensi
  const eatOutMap     = Object.fromEntries(eatOuts.map(e => [e.title, e.id]))
  const restaurantMap = Object.fromEntries(restaurants.map(r => [r.name, r.id]))

  const relations = [
    { eatOut: 'Soto Betawi Campur Spesial', restaurant: 'Soto Betawi Kenangan' },
    { eatOut: 'Soto Betawi Campur Spesial', restaurant: 'Warung Mie Buk Budi' },
    { eatOut: 'Mie Ayam Gamat',             restaurant: 'Warung Mie Buk Budi' },
    { eatOut: 'Nasi Rames Ayam',            restaurant: 'RM Padang Pagi Sore' },
    { eatOut: 'Nasi Padang Rendang',        restaurant: 'RM Padang Pagi Sore' },
    { eatOut: 'Pisang Goreng Crispy',       restaurant: 'Kedai Omah Kulina' },
    { eatOut: 'Nasi Uduk Betawi',           restaurant: 'Soto Betawi Kenangan' },
    { eatOut: 'Nasi Uduk Betawi',           restaurant: 'Nasi Goreng Bang Uding' },
    { eatOut: 'Tempe Mendoan',              restaurant: 'Warung Mie Buk Budi' },
    { eatOut: 'Pastel Isi Telur',           restaurant: 'Kedai Omah Kulina' },
  ]

  let count = 0
  for (const rel of relations) {
    const eatOutId     = eatOutMap[rel.eatOut]
    const restaurantId = restaurantMap[rel.restaurant]

    if (!eatOutId || !restaurantId) continue

    const existing = await prisma.eatOutRestaurant.findUnique({
      where: { eat_out_id_restaurant_id: { eat_out_id: eatOutId, restaurant_id: restaurantId } }
    })

    if (!existing) {
      await prisma.eatOutRestaurant.create({
        data: { eat_out_id: eatOutId, restaurant_id: restaurantId }
      })
      count++
    }
  }

  console.log(`   ✓ ${count} eat out-restaurant relations seeded`)
}