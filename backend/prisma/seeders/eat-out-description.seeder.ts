import { PrismaClient } from '@generated/prisma/client'
import OpenAI from 'openai';

const MODELS = [
  'gemini/gemini-2.0-flash-lite',
  'gemini/gemini-2.0-flash',
  'gpt-4o-mini',
];

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateDescription(client: OpenAI, title: string): Promise<string | null> {
  const prompt = `Buatkan deskripsi singkat 1 kalimat dalam Bahasa Indonesia untuk rekomendasi makan bernama "${title}". Deskripsi harus menarik dan menggugah selera. Langsung tulis deskripsinya saja tanpa tanda kutip.`;

  for (const model of MODELS) {
    try {
      const response = await client.chat.completions.create({
        model,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 100,
        temperature: 0.3,
      });
      const content = response.choices[0].message.content?.trim() ?? '';
      if (content) return content;
    } catch (error: any) {
      const status = error?.status ?? error?.response?.status;
      console.warn(`  ⚠ Model ${model} gagal (${status}), coba berikutnya...`);
      if (status === 401 || status === 402) throw new Error('API key tidak valid atau saldo habis');
      continue;
    }
  }

  throw new Error('Semua model AI gagal merespons');
}

export async function seedEatOutDescriptions(prisma: PrismaClient) {
  console.log('\n🤖 Seeder: Generate Deskripsi Eat Out pakai AI');
  console.log('━'.repeat(50));

  const apiKey  = process.env.OPENAI_API_KEY;
  const baseURL = process.env.OPENAI_BASE_URL;

  if (!apiKey) {
    console.error('💥 OPENAI_API_KEY tidak ditemukan di .env!\n');
    return;
  }

  const client = new OpenAI({ apiKey, baseURL });

  const allEatOuts = await prisma.eatOut.findMany({
    where: { deleted_at: null },
    select: { id: true, title: true, description: true },
    orderBy: { id: 'asc' },
  });

  const eatOuts = allEatOuts.filter((e) => !e.description || e.description.trim() === '');

  console.log(`📋 Ditemukan ${eatOuts.length} eat out yang perlu deskripsi\n`);

  if (eatOuts.length === 0) {
    console.log('✅ Semua eat out sudah punya deskripsi.\n');
    return;
  }

  const stats = { success: 0, error: 0 };

  for (let i = 0; i < eatOuts.length; i++) {
    const eatOut = eatOuts[i];
    const prefix = `[${i + 1}/${eatOuts.length}]`;

    process.stdout.write(`${prefix} ✍️  "${eatOut.title}"... `);

    try {
      const description = await generateDescription(client, eatOut.title);
      if (description) {
        console.log(`✅\n          "${description}"\n`);
        await prisma.eatOut.update({
          where: { id: eatOut.id },
          data: { description },
        });
        stats.success++;
      }
    } catch (err: any) {
      console.log(`💥 Error: ${err.message}`);
      stats.error++;
    }

    if (i < eatOuts.length - 1) await delay(500);
  }

  console.log('\n' + '━'.repeat(50));
  console.log(`✅ Berhasil  : ${stats.success}`);
  console.log(`💥 Error     : ${stats.error}`);
  console.log('━'.repeat(50) + '\n');
}