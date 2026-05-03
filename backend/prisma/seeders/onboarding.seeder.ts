import { PrismaClient } from '@generated/prisma/client'
import * as bcrypt from 'bcryptjs'

const ONBOARDING_QUESTIONS = [
  { id: 1,  question: 'Makanan apa yang bikin kamu pengen nambah terus?',                                    options: ['Nasi Goreng', 'Mie Ayam Bakso', 'Martabak Manis', 'Ayam Goreng'] },
  { id: 2,  question: 'Makanan apa yang enak di awal, tapi cepet bikin eneg?',                              options: ['Makanan Bersantan', 'Makanan Terlalu Manis', 'Gorengan Berminyak', 'Dessert Creamy'] },
  { id: 3,  question: 'Kalau ketemu makanan yang kurang enak, biasanya kau bilang kurang apa?',             options: ['Kurang Asin', 'Kurang Gurih', 'Kurang Pedas', 'Kurang Nendang'] },
  { id: 4,  question: '"Pedas" itu buat kamu soal rasa, atau soal panas?',                                  options: ['Pedas Buat Rasa', 'Pedas Buat Panas', 'Keduanya', 'Tergantung Sambalnya'] },
  { id: 5,  question: 'Kamu lebih pilih makanan berkuah atau kering?',                                      options: ['Berkuah', 'Kering', 'Tergantung Cuaca', 'Tergantung Mood'] },
  { id: 6,  question: 'Adakah makanan yang kamu suka, tapi cuma dari tempat tertentu?',                     options: ['Bakso Langganan', 'Kopi Dari Satu Kafe', 'Ayam Geprek Tertentu', 'Tidak Ada'] },
  { id: 7,  question: 'Kalau lagi makan di luar, kamu lebih sering pesan yang aman, atau coba yang baru?', options: ['Hampir Selalu Sama', 'Kadang Eksplor', 'Sering Coba Menu Baru'] },
  { id: 8,  question: 'Menurut kamu, makanan enak itu sederhana aja, atau harus yang rame?',                options: ['Sederhana Aja', 'Banyak Lapisan Rasa', 'Tergantung Mood'] },
  { id: 9,  question: 'Adakah bau makanan yang bikin kamu langsung nggak selera?',                          options: ['Bau Amis', 'Fermentasi', 'Bau Menyengat Tertentu', 'Tidak Ada'] },
  { id: 10, question: 'Kalau disuruh makan atau pesan buat orang lain, kamu mikirin apa dulu?',             options: ['Aman Buat Semua', 'Yang Kamu Suka', 'Yang Keliatan Wah', 'Yang Bikin Kenyang'] },
]

const USER_PROFILES = [
  // ========== PECINTA PEDAS GURIH ==========
  { name: 'Budi Santoso',    email: 'budi.santoso@test.com',    answers: [3, 2, 2, 2, 1, 2, 2, 1, 3, 3], desc: 'Pecinta Pedas Gurih' },
  { name: 'Rina Wijaya',     email: 'rina.wijaya@test.com',     answers: [0, 2, 2, 0, 1, 2, 2, 1, 3, 3], desc: 'Pecinta Pedas Nasi Goreng' },
  { name: 'Dedi Kurniawan',  email: 'dedi.kurniawan@test.com',  answers: [3, 2, 2, 2, 3, 2, 1, 1, 3, 3], desc: 'Ayam Pedas Fleksibel' },
  // ========== PENCINTA KUAH ==========
  { name: 'Siti Rahayu',     email: 'siti.rahayu@test.com',     answers: [1, 0, 1, 3, 0, 0, 0, 0, 1, 0], desc: 'Soup Lover Konsisten' },
  { name: 'Hendra Pratama',  email: 'hendra.pratama@test.com',  answers: [1, 0, 1, 3, 0, 0, 0, 0, 0, 0], desc: 'Precision Eater Berkuah' },
  { name: 'Dewi Susanti',    email: 'dewi.susanti@test.com',    answers: [1, 1, 1, 0, 0, 0, 1, 0, 1, 0], desc: 'Suka Berkuah Gurih Anti Manis' },
  { name: 'Agus Setiawan',   email: 'agus.setiawan@test.com',   answers: [1, 0, 1, 2, 0, 0, 0, 0, 0, 3], desc: 'Soup Lover Sejati' },
  // ========== SWEET TOOTH ==========
  { name: 'Maya Indah',      email: 'maya.indah@test.com',      answers: [2, 0, 0, 3, 3, 1, 1, 2, 0, 2], desc: 'Sweet Tooth Mood Eater' },
  { name: 'Fitri Handayani', email: 'fitri.handayani@test.com', answers: [2, 0, 0, 3, 2, 1, 1, 2, 2, 2], desc: 'Suka Manis dan Dessert' },
  // ========== PETUALANG KULINER ==========
  { name: 'Rizky Pratama',   email: 'rizky.pratama@test.com',   answers: [3, 3, 3, 2, 3, 3, 2, 1, 3, 1], desc: 'Social Risk Taker' },
  { name: 'Lestari Ningrum', email: 'lestari.ningrum@test.com', answers: [0, 3, 3, 2, 3, 3, 2, 1, 3, 1], desc: 'Food Explorer' },
  { name: 'Bagas Wicaksono', email: 'bagas.wicaksono@test.com', answers: [3, 2, 3, 1, 1, 3, 2, 1, 3, 2], desc: 'Petualang Kuliner Kering' },
  // ========== COMFORT EATER ==========
  { name: 'Nurul Hidayah',   email: 'nurul.hidayah@test.com',   answers: [0, 0, 1, 3, 2, 0, 0, 0, 1, 0], desc: 'Comfort Eater Familiar' },
  { name: 'Wahyu Eko',       email: 'wahyu.eko@test.com',       answers: [1, 0, 1, 3, 0, 0, 0, 0, 2, 3], desc: 'Comfort Seeker Anti Aroma' },
  { name: 'Sri Wahyuni',     email: 'sri.wahyuni@test.com',     answers: [0, 1, 1, 3, 2, 0, 0, 0, 1, 0], desc: 'Comfort Seeker Simple' },
  // ========== BALANCED ==========
  { name: 'Andi Firmansyah', email: 'andi.firmansyah@test.com', answers: [0, 2, 1, 3, 2, 1, 1, 2, 3, 0], desc: 'Balanced Fleksibel' },
  { name: 'Yuni Astuti',     email: 'yuni.astuti@test.com',     answers: [3, 1, 2, 0, 1, 2, 1, 2, 0, 3], desc: 'Fleksibel Pedas Ringan' },
  { name: 'Dian Permata',    email: 'dian.permata@test.com',    answers: [0, 3, 0, 3, 0, 3, 1, 0, 3, 3], desc: 'Simple Suka Berkuah' },
  { name: 'Tono Subekti',    email: 'tono.subekti@test.com',    answers: [1, 2, 1, 2, 0, 0, 0, 0, 0, 3], desc: 'Precision Eater Berkuah Gurih' },
  { name: 'Endah Kurnia',    email: 'endah.kurnia@test.com',    answers: [2, 2, 0, 0, 1, 1, 2, 1, 2, 2], desc: 'Manis Kompleks Anti Gorengan' },
]

function estimateTastePalette(answers: number[]) {
  const spicy   = [2, 3].includes(answers[2]) ? 7 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 3)
  const savory  = [1, 3].includes(answers[2]) ? 7 + Math.floor(Math.random() * 3) : 4 + Math.floor(Math.random() * 3)
  const berkuah = answers[4] === 0 ? 7 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 3)
  const sweet   = answers[0] === 2 ? 7 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 3)
  const aroma   = answers[8] === 3 ? 7 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 3)

  return {
    spicy:                 Math.min(spicy, 10),
    savory:                Math.min(savory, 10),
    bear_fruit:            Math.min(berkuah, 10),
    sweet:                 Math.min(sweet, 10),
    strong_odor_tolerance: Math.min(aroma, 10),
  }
}

export async function seedUsersOnboarding(prisma: PrismaClient) {
  const password = await bcrypt.hash('Password123!', 10)

  let created = 0
  let skipped = 0

  for (const profile of USER_PROFILES) {
    try {
      const exists = await prisma.user.findUnique({ where: { email: profile.email } })
      if (exists) {
        skipped++
        continue
      }

      const user = await prisma.user.create({
        data: {
          name:          profile.name,
          email:         profile.email,
          password,
          status:        'active',
          is_on_boarded: true,
        },
      })

      const formattedAnswers = profile.answers.map((answerIndex, i) => ({
        question: ONBOARDING_QUESTIONS[i].question,
        answer:   ONBOARDING_QUESTIONS[i].options[answerIndex],
      }))

      await prisma.onboarding.create({
        data: { user_id: user.id, answers: formattedAnswers, completed: true },
      })

      const palette = estimateTastePalette(profile.answers)

      await prisma.tastePalette.create({
        data: {
          user_id:               user.id,
          taste_type:            [profile.desc],
          ...palette,
          precision_eater:       `${profile.name} - ${profile.desc}`,
          comfort_seeker:        'Menunggu kalibrasi AI',
          social_risk_taker:     'Menunggu kalibrasi AI',
          snack_recommendations: [],
          summary_ai:            `Profil ${profile.desc} - menunggu kalibrasi AI`,
        },
      })

      console.log(`      • ${profile.name} (${profile.desc})`)
      created++
    } catch (error) {
      console.error(`      ✗ Failed: ${profile.email}`, error)
    }
  }

  console.log(`   ✓ ${created} users created, ${skipped} skipped`)
}