import { PrismaClient } from '@generated/prisma/client'
import axios from 'axios'

const BATCH_SIZE = 5
const DELAY_MS   = 500

async function generateTitleFriendly(title: string, category: string): Promise<string> {
  const prompt = `
Kamu adalah copywriter kuliner Indonesia dari aplikasi NAGIH.

Buatkan nama tampilan yang menarik untuk makanan berikut:
- Nama: "${title}"
- Kategori: "${category}"

ATURAN:
- Tepat 3 kata saja
- Gabungkan nama makanan dengan kata sifat yang menggugah selera
- Bisa tambahkan kata seperti: Spesial, Original, Istimewa, Khas, Nikmat, Lezat, Gurih, Pedas, dll
- Bahasa Indonesia
- HANYA balas dengan 3 kata saja, tanpa tanda kutip, tanpa penjelasan apapun

Contoh:
- Soto Betawi + Sup → Soto Betawi Spesial
- Nasi Goreng + Nasi → Nasi Goreng Istimewa
- Ayam Geprek + Ayam → Ayam Geprek Gurih
- Es Teh Manis + Minuman → Es Teh Segar
  `.trim()

  const response = await axios.post(
    `${process.env.OPENAI_BASE_URL}/chat/completions`,
    {
      model:      'gemini/gemini-2.5-flash-lite',
      max_tokens: 30,
      messages:   [{ role: 'user', content: prompt }],
    },
    {
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type':  'application/json',
      },
      timeout: 15000,
    },
  )

  const result = response.data.choices?.[0]?.message?.content ?? ''
  return result.trim().replace(/^["']|["']$/g, '')
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function seedTitleFriendly(prisma: PrismaClient) {
  console.log('\n📝 Seeding title_friendly for eat_outs...')

  const eatOuts = await prisma.eatOut.findMany({
    where:   { deleted_at: null },
    select:  { id: true, title: true, category: true, title_friendly: true },
    orderBy: { id: 'asc' },
  })

  console.log(`Found ${eatOuts.length} eat outs`)

  let success = 0
  let failed  = 0

  for (let i = 0; i < eatOuts.length; i += BATCH_SIZE) {
    const batch = eatOuts.slice(i, i + BATCH_SIZE)
    console.log(`Batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(eatOuts.length / BATCH_SIZE)}`)

    await Promise.all(
      batch.map(async (eatOut) => {
        try {
          const newTitleFriendly = await generateTitleFriendly(eatOut.title, eatOut.category)

          await prisma.eatOut.update({
            where: { id: eatOut.id },
            data:  { title_friendly: newTitleFriendly },
          })

          console.log(`  ✅ "${eatOut.title}" (${eatOut.category}) → "${newTitleFriendly}"`)
          success++
        } catch (error: any) {
          console.error(`  ❌ "${eatOut.title}" failed: ${error?.message}`)
          failed++
        }
      })
    )

    if (i + BATCH_SIZE < eatOuts.length) {
      await sleep(DELAY_MS)
    }
  }

  console.log(`✅ title_friendly seeded: ${success} success, ${failed} failed\n`)
}