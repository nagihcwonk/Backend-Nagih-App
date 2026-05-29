import { PrismaClient } from '@generated/prisma/client'
import axios from 'axios';

const CONFIG = {
  searchRadiusMeters: 300,
  delayBetweenRequests: 2000,
  defaultOpenHours: '08:00 - 22:00',
  overpassEndpoints: [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ],
};

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseOsmOpeningHours(osmHours: string): string | null {
  if (!osmHours) return null;
  if (osmHours.trim() === '24/7') return '00:00 - 24:00';

  const timeMatch = osmHours.match(/(\d{2}:\d{2})-(\d{2}:\d{2})/);
  if (timeMatch) return `${timeMatch[1]} - ${timeMatch[2]}`;

  return null;
}

async function queryOsmOpeningHours(
  lat: number,
  lng: number,
  restaurantName: string,
  endpointIndex = 0,
): Promise<string | null> {
  if (endpointIndex >= CONFIG.overpassEndpoints.length) {
    throw new Error('Semua Overpass endpoint gagal');
  }

  const endpoint = CONFIG.overpassEndpoints[endpointIndex];
  const query = `[out:json][timeout:25];(node["opening_hours"](around:${CONFIG.searchRadiusMeters},${lat},${lng});way["opening_hours"](around:${CONFIG.searchRadiusMeters},${lat},${lng}););out body;`;

  try {
    const response = await axios.get(endpoint, {
      params: { data: query },
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'NagihApp/1.0 (restaurant opening hours seeder)',
      },
      timeout: 30000,
    });

    const elements: any[] = response.data?.elements || [];
    if (elements.length === 0) return null;

    const nameLower = restaurantName.toLowerCase().replace(/[^a-z0-9\s]/g, '');
    let bestMatch: string | null = null;
    let bestScore = -1;

    for (const el of elements) {
      const elName = (el.tags?.name || '').toLowerCase().replace(/[^a-z0-9\s]/g, '');
      const osmHours: string = el.tags?.opening_hours;
      if (!osmHours) continue;

      let score = 0;
      const nameWords = nameLower.split(/\s+/).filter(Boolean);
      const elWords = elName.split(/\s+/).filter(Boolean);

      for (const word of nameWords) {
        if (elWords.includes(word)) score += 2;
        else if (elWords.some((w: string) => w.includes(word) || word.includes(w))) score += 1;
      }

      if (elName === nameLower) score = 999;
      if (score > bestScore) {
        bestScore = score;
        bestMatch = osmHours;
      }
    }

    if (!bestMatch && elements.length === 1 && elements[0].tags?.opening_hours) {
      bestMatch = elements[0].tags.opening_hours;
    }

    return bestMatch || null;
  } catch (err: any) {
    const status = err.response?.status;
    const code = err.code;
    if (status === 429) {
      console.log(`  ⚠ Rate limit (429), tunggu 5 detik...`);
      await delay(5000);
      return queryOsmOpeningHours(lat, lng, restaurantName, endpointIndex);
    }
    if (code === 'ECONNABORTED' || code === 'ECONNREFUSED' || (status && status >= 500)) {
      console.log(`  ⚠ Endpoint ${endpointIndex + 1} gagal (${status || code}), coba fallback...`);
      await delay(2000);
      return queryOsmOpeningHours(lat, lng, restaurantName, endpointIndex + 1);
    }
    throw new Error(
      `HTTP ${status || code || 'unknown'}: ${err.message}` +
      (err.response?.data ? ` | body: ${JSON.stringify(err.response.data).slice(0, 100)}` : ''),
    );
  }
}

export async function seedOpenHours(prisma: PrismaClient) {
  console.log('\n🗺  Seeder: Patch Open Hours dari OpenStreetMap');
  console.log('━'.repeat(50));

  const allRestaurants = await prisma.restaurant.findMany({
    where: { deleted_at: null },
    select: { id: true, name: true, address: true, lat: true, long: true, open_hours: true },
    orderBy: { id: 'asc' },
  });

  const restaurants = allRestaurants.filter(
    (r) => !r.open_hours || !/^\d{2}:\d{2} - \d{2}:\d{2}$/.test(r.open_hours),
  );

  console.log(`📋 Ditemukan ${restaurants.length} restoran yang perlu diproses\n`);

  if (restaurants.length === 0) {
    console.log('✅ Semua restoran sudah punya jam buka.\n');
    return;
  }

  const stats = { found: 0, fallback: 0, error: 0, skipped: 0 };

  for (let i = 0; i < restaurants.length; i++) {
    const resto = restaurants[i];
    const prefix = `[${i + 1}/${restaurants.length}]`;

    if (!resto.lat || !resto.long) {
      console.log(`${prefix} ⏭  SKIP "${resto.name}" - koordinat tidak ada`);
      stats.skipped++;
      continue;
    }

    process.stdout.write(`${prefix} 🔍 "${resto.name}"... `);

    try {
      const osmHours = await queryOsmOpeningHours(resto.lat, resto.long, resto.name);
      const parsedHours = osmHours ? parseOsmOpeningHours(osmHours) : null;

      if (parsedHours) {
        // ✅ Ditemukan di OSM
        console.log(`✅ ${parsedHours}`);
        await prisma.restaurant.update({
          where: { id: resto.id },
          data: { open_hours: parsedHours },
        });
        stats.found++;
      } else {
        // ⚠ Tidak ditemukan — pakai default
        console.log(`⚠  Tidak ditemukan, pakai default: "${CONFIG.defaultOpenHours}"`);
        await prisma.restaurant.update({
          where: { id: resto.id },
          data: { open_hours: CONFIG.defaultOpenHours },
        });
        stats.fallback++;
      }
    } catch (err: any) {
      console.log(`💥 Error: ${err.message}`);
      stats.error++;
    }

    if (i < restaurants.length - 1) await delay(CONFIG.delayBetweenRequests);
  }

  console.log('\n' + '━'.repeat(50));
  console.log(`✅ Dari OSM    : ${stats.found}`);
  console.log(`⚠  Default     : ${stats.fallback}`);
  console.log(`⏭  Skip        : ${stats.skipped}`);
  console.log(`💥 Error       : ${stats.error}`);
  console.log('━'.repeat(50) + '\n');
}