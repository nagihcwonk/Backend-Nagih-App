import { PrismaClient } from '@generated/prisma/client'


export async function patchCookSelfImageUrl(prisma: PrismaClient) {
  console.log('\n🔧 Patch: Update image_url .png → .jpg di master_cook_self_recipes')
  console.log('━'.repeat(55))

  // Ambil semua master recipe yang image_url-nya mengandung .png
  const masters = await prisma.masterCookSelfRecipe.findMany({
    where: {
      deleted_at: null,
      image_url:  { contains: '.png' },
    },
    select: { id: true, title: true, image_url: true },
  })

  console.log(`📋 Ditemukan ${masters.length} master recipe dengan image .png\n`)

  let updated = 0
  let errors  = 0

  for (const master of masters) {
    try {
      const newUrl = master.image_url!.replace(/\.png$/i, '.jpg')
      await prisma.masterCookSelfRecipe.update({
        where: { id: master.id },
        data:  { image_url: newUrl },
      })
      console.log(`✅ "${master.title}" → ${newUrl}`)
      updated++
    } catch (err: any) {
      console.log(`💥 Error "${master.title}": ${err.message}`)
      errors++
    }
  }

  console.log('\n' + '━'.repeat(55))
  console.log(`✅ Updated : ${updated}`)
  console.log(`💥 Errors  : ${errors}`)
  console.log('━'.repeat(55) + '\n')

  await prisma.$disconnect()
}