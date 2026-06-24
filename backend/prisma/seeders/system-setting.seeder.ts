import { PrismaClient } from '@generated/prisma/client'

export async function seedSystemSettings(prisma: PrismaClient) {
  const settings = [
    {
      key: 'restaurant_generator_preview_daily_limit',
      value: '3',
      type: 'number',
      group: 'restaurant_generator',
      description: 'Batas generate preview restaurant dari Google Places per user per hari',
      is_active: true,
    },
  ]

  for (const setting of settings) {
    await prisma.systemSetting.upsert({
      where: {
        key: setting.key,
      },
      update: {
        value: setting.value,
        type: setting.type,
        group: setting.group,
        description: setting.description,
        is_active: setting.is_active,
      },
      create: setting,
    })
  }

  console.log(`   ✓ ${settings.length} system settings seeded`)
}