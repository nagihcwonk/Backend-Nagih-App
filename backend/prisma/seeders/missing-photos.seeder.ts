import { PrismaClient } from '@generated/prisma/client'
import axios from 'axios'
import * as fs from 'fs'
import * as path from 'path'
import { v4 as uuidv4 } from 'uuid'

const PEXELS_API_KEY = process.env.PEXELS_API_KEY ?? ''
const PEXELS_URL     = 'https://api.pexels.com/v1'

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

async function searchPexelsPhoto(keyword: string, folder: 'eat-out' | 'restaurant'): Promise<string | null> {
  try {
    // Coba dengan keyword spesifik dulu
    let response = await axios.get(`${PEXELS_URL}/search`, {
      headers: { Authorization: '7tFnvZBEGjnXB7AkV2FSyzEsOAu71q3WLLJGOwIcQJLNr8t44rda45fE' },
      params:  { query: `${keyword} food Indonesia`, per_page: 1, page: 1 },
      timeout: 10000,
    })

    let photo = response.data?.photos?.[0]

    // Fallback: keyword lebih umum
    if (!photo) {
      const simpleKeyword = keyword.split(' ')[0]
      response = await axios.get(`${PEXELS_URL}/search`, {
        headers: { Authorization: '7tFnvZBEGjnXB7AkV2FSyzEsOAu71q3WLLJGOwIcQJLNr8t44rda45fE' },
        params:  { query: `${simpleKeyword} Indonesian food`, per_page: 1, page: 1 },
        timeout: 10000,
      })
      photo = response.data?.photos?.[0]
    }

    // Fallback terakhir: cari "Indonesian food" generic
    if (!photo) {
      response = await axios.get(`${PEXELS_URL}/search`, {
        headers: { Authorization: PEXELS_API_KEY },
        params:  { query: 'Indonesian food', per_page: 1, page: 1 },
        timeout: 10000,
      })
      photo = response.data?.photos?.[0]
    }

    if (!photo) return null

    const imageUrl = photo.src?.medium ?? photo.src?.original
    if (!imageUrl) return null

    // Download dan simpan lokal
    const dlResponse = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 15000 })
    const ext        = dlResponse.headers['content-type']?.includes('png') ? 'png' : 'jpg'
    const filename   = `${uuidv4()}.${ext}`
    const uploadDir  = path.join(process.cwd(), 'uploads', folder)

    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true })
    fs.writeFileSync(path.join(uploadDir, filename), dlResponse.data)

    return `/uploads/${folder}/${filename}`
  } catch (error: any) {
    console.log(`   ✗ Pexels ERROR [${keyword}]:`, error?.response?.status, error?.response?.data?.message ?? error?.message)
    return null
  }
}

export async function seedMissingPhotos(prisma: PrismaClient) {
  console.log('   → Update SEMUA foto eat_outs dan restaurants dari Pexels...')

  let eatOutFixed     = 0
  let restaurantFixed = 0
  let failed          = 0

  // ----- Update SEMUA EatOut (bukan hanya yang null) -----
  const eatOuts = await prisma.eatOut.findMany({
    where:  { deleted_at: null },
    select: { id: true, title: true, category: true },
  })

  console.log(`   → ${eatOuts.length} eat_out akan diupdate fotonya`)

  for (const eatOut of eatOuts) {
    // Cari dengan title dulu, fallback ke category
    let imageUrl = await searchPexelsPhoto(eatOut.title, 'eat-out')
    if (!imageUrl) imageUrl = await searchPexelsPhoto(eatOut.category, 'eat-out')

    if (imageUrl) {
      await prisma.eatOut.update({
        where: { id: eatOut.id },
        data:  { image_url: imageUrl },
      })
      console.log(`   ✓ EatOut: ${eatOut.title}`)
      eatOutFixed++
    } else {
      console.log(`   ✗ Gagal: ${eatOut.title}`)
      failed++
    }

    await delay(300)
  }

  // ----- Update SEMUA Restaurant (bukan hanya yang null) -----
  const restaurants = await prisma.restaurant.findMany({
    where:  { deleted_at: null },
    select: { id: true, name: true },
  })

  console.log(`   → ${restaurants.length} restaurant akan diupdate fotonya`)

  for (const restaurant of restaurants) {
    const imageUrl = await searchPexelsPhoto(restaurant.name, 'restaurant')

    if (imageUrl) {
      await prisma.restaurant.update({
        where: { id: restaurant.id },
        data:  { image_url: imageUrl },
      })
      console.log(`   ✓ Restaurant: ${restaurant.name}`)
      restaurantFixed++
    } else {
      console.log(`   ✗ Gagal: ${restaurant.name}`)
      failed++
    }

    await delay(300)
  }

  console.log(`   ✓ ${eatOutFixed} eat_out foto berhasil diupdate`)
  console.log(`   ✓ ${restaurantFixed} restaurant foto berhasil diupdate`)
  console.log(`   ✗ ${failed} item gagal`)
}