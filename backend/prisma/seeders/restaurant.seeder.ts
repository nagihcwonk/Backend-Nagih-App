import { PrismaClient } from '@generated/prisma/client'

export async function seedRestaurants(prisma: PrismaClient) {
  const restaurants = [
    {
      name: 'Soto Betawi Kenangan',
      address: 'Jl. Ir. H. Juanda No.10, Bekasi Timur',
      open_hours: '07:00-21:00',
      lat: -6.2467792,
      long: 107.0071746,
      google_maps_url: 'https://maps.app.goo.gl/example1',
    },
    {
      name: 'RM Padang Pagi Sore',
      address: 'Jl. Ahmad Yani No.55, Bekasi Selatan',
      open_hours: '06:00-22:00',
      lat: -6.2612,
      long: 106.9942,
      google_maps_url: 'https://maps.app.goo.gl/example2',
    },
    {
      name: 'Warung Mie Buk Budi',
      address: 'Jl. Cut Meutia No.12, Bekasi Kota',
      open_hours: '08:00-20:00',
      lat: -6.2389,
      long: 106.9921,
      google_maps_url: 'https://maps.app.goo.gl/example3',
    },
    {
      name: 'Kedai Omah Kulina',
      address: 'BSD, Tangerang Selatan',
      open_hours: '10:00-22:00',
      lat: -6.3011,
      long: 106.6537,
      google_maps_url: 'https://maps.app.goo.gl/example4',
    },
    {
      name: 'Nasi Goreng Bang Uding',
      address: 'Jl. Dewi Sartika No.33, Cawang',
      open_hours: '17:00-02:00',
      lat: -6.2534,
      long: 106.8712,
      google_maps_url: 'https://maps.app.goo.gl/example5',
    },
  ]

  for (const restaurant of restaurants) {
    await prisma.restaurant.upsert({
      where: { restaurant_uuid: restaurant.name }, // pakai name sebagai temp key
      update: {},
      create: restaurant,
    }).catch(async () => {
      // Kalau upsert gagal karena unique constraint, langsung create
      const existing = await prisma.restaurant.findFirst({
        where: { name: restaurant.name }
      })
      if (!existing) {
        await prisma.restaurant.create({ data: restaurant })
      }
    })
  }

  console.log(`   ✓ ${restaurants.length} restaurants seeded`)
}