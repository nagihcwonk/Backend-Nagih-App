import { PrismaClient } from '@generated/prisma/client'
import * as bcrypt from 'bcryptjs'

export async function seedUsers(prisma: PrismaClient) {
  const hashedPassword = await bcrypt.hash('password123', 10)

  const users = [
    {
      name: 'Admin Nagih',
      email: 'admin@nagih.tech',
      password: hashedPassword,
      status: 'active',
    },
    {
      name: 'Gibran Rakabuming',
      email: 'gibran@nagih.tech',
      password: hashedPassword,
      status: 'active',
    },
    {
      name: 'Budi Santoso',
      email: 'budi@nagih.tech',
      password: hashedPassword,
      status: 'active',
    },
  ]

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: user,
    })
  }

  console.log(`   ✓ ${users.length} users seeded`)
}