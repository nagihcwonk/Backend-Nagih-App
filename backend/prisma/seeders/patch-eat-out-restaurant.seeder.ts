import { PrismaClient } from '@generated/prisma/client'
import OpenAI from 'openai'

const MODELS = [
  'gemini/gemini-2.0-flash-lite',
  'gemini/gemini-2.0-flash',
  'gpt-4o-mini',
]

const CATEGORIES = [
  'Sup & Soto', 'Nasi & Bubur', 'Lauk Pauk', 'Mie & Bihun',
  'Sate & Bakar', 'Sayur & Urap', 'Seafood', 'Makanan Daerah',
  'Minuman Panas', 'Minuman Dingin', 'Jus & Minuman Buah',
  'Kopi Nusantara', 'Gorengan', 'Kue Tradisional', 'Jajanan Pasar',
  'Sambal',
]

function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function askAI(client: OpenAI, prompt: string): Promise<string | null> {
  for (const model of MODELS) {
    try {
      const res = await client.chat.completions.create({
        model,
        messages:    [{ role: 'user', content: prompt }],
        max_tokens:  200,
        temperature: 0.1,
      })
      const content = res.choices[0].message.content?.trim()
      if (content) return content
    } catch (err: any) {
      const status = err?.status ?? err?.response?.status
      if (status === 401 || status === 402) throw new Error('API key tidak valid atau saldo habis')
      continue
    }
  }
  return null
}

export async function patchEatOutCategoryAndRestaurant(prisma: PrismaClient) {
  console.log('\n🤖 Seeder: Patch Category & Restaurant Eat Out pakai AI')
  console.log('━'.repeat(55))

  const apiKey  = process.env.OPENAI_API_KEY
  const baseURL = process.env.OPENAI_BASE_URL
  if (!apiKey) {
    console.error('💥 OPENAI_API_KEY tidak ditemukan di .env!\n')
    return
  }

  const client = new OpenAI({ apiKey, baseURL })

  // Ambil semua data
  const [eatOuts, allRestaurants] = await Promise.all([
    prisma.eatOut.findMany({
      where:   { deleted_at: null },
      select:  { id: true, eat_out_uuid: true, title: true, category: true, price: true, rating: true, is_top_rating: true },
      orderBy: { id: 'asc' },
    }),
    prisma.restaurant.findMany({
      where:  { deleted_at: null },
      select: { id: true, name: true },
    }),
  ])

  console.log(`📋 ${eatOuts.length} eat out | ${allRestaurants.length} restaurant\n`)

  // Buat string list restaurant (hemat token)
  const restaurantList = allRestaurants
    .map((r, i) => `${i + 1}. ${r.name}`)
    .join('\n')

  const stats = { categoryUpdated: 0, relationUpdated: 0, priceUpdated: 0, error: 0 }

  for (let i = 0; i < eatOuts.length; i++) {
    const eatOut = eatOuts[i]
    const prefix = `[${i + 1}/${eatOuts.length}]`

    process.stdout.write(`${prefix} 🤖 "${eatOut.title}"... `)

    try {
      const prompt = `Kamu adalah sistem kategorisasi makanan Indonesia.

Makanan: "${eatOut.title}"

Tugas 1 - Pilih category yang paling tepat dari list ini (pilih TEPAT SATU):
${CATEGORIES.join(', ')}

Tugas 2 - Dari list restaurant berikut, pilih NOMOR restaurant yang paling cocok untuk menjual makanan "${eatOut.title}":
${restaurantList}

Tugas 3 - Berapa harga rata-rata makanan "${eatOut.title}" di Jakarta? Jawab integer kelipatan 1000 (contoh: 25000).

Jawab HANYA dalam format JSON ini (tanpa markdown):
{"category": "<category>", "restaurant_number": <nomor>, "price": <harga>}`

      const raw = await askAI(client, prompt)
      if (!raw) throw new Error('Tidak ada response dari AI')

      const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim())
      const newCategory     = parsed.category
      const restaurantIndex = parseInt(parsed.restaurant_number) - 1
      const newPrice        = parseInt(parsed.price) || 0

      // Validasi
      if (!CATEGORIES.includes(newCategory)) throw new Error(`Category tidak valid: ${newCategory}`)
      if (restaurantIndex < 0 || restaurantIndex >= allRestaurants.length) throw new Error(`Index restaurant tidak valid: ${restaurantIndex + 1}`)

      const bestRestaurant = allRestaurants[restaurantIndex]

      console.log(`✅ ${newCategory} | ${bestRestaurant.name} | Rp${newPrice.toLocaleString('id')}`)

      // Update category + price (hanya update price kalau masih 0)
      const updateData: any = {}
      if (newCategory !== eatOut.category) updateData.category = newCategory
      if (eatOut.price === 0 && newPrice > 0) updateData.price = newPrice

      // is_top_rating berdasarkan rating
      if (eatOut.rating !== undefined) {
        updateData.is_top_rating = (eatOut as any).rating >= 4
      }

      if (Object.keys(updateData).length > 0) {
        await prisma.eatOut.update({ where: { id: eatOut.id }, data: updateData })
        if (updateData.category) stats.categoryUpdated++
        if (updateData.price)    stats.priceUpdated++
      }

      // Upsert relasi restaurant (hapus semua lama, ganti dengan yang AI pilih)
      await prisma.eatOutRestaurant.deleteMany({ where: { eat_out_id: eatOut.id } })
      await prisma.eatOutRestaurant.create({
        data: { eat_out_id: eatOut.id, restaurant_id: bestRestaurant.id },
      })
      stats.relationUpdated++

    } catch (err: any) {
      console.log(`💥 Error: ${err.message}`)
      stats.error++
    }

    if (i < eatOuts.length - 1) await delay(500)
  }

  console.log('\n' + '━'.repeat(55))
  console.log(`📁 Category diupdate : ${stats.categoryUpdated}`)
  console.log(`💰 Price diupdate    : ${stats.priceUpdated}`)
  console.log(`🔗 Relasi diupdate   : ${stats.relationUpdated}`)
  console.log(`💥 Error             : ${stats.error}`)
  console.log('━'.repeat(55) + '\n')

  await prisma.$disconnect()
}