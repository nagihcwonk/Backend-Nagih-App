import { PrismaClient } from '@generated/prisma/client'
import axios from 'axios'
import * as fs from 'fs'
import * as path from 'path'
import { v4 as uuidv4 } from 'uuid'

const GOOGLE_API_KEY = process.env.GOOGLE_PLACES_API_KEY ?? ''
const BASE_URL       = 'https://maps.googleapis.com/maps/api/place'

// ==================== KOTA DKI JAKARTA ====================

const KOTA_DKI = [
  { name: 'Jakarta Barat',   lat: -6.1688, long: 106.7583 },
  { name: 'Jakarta Pusat',   lat: -6.1862, long: 106.8346 },
  { name: 'Jakarta Selatan', lat: -6.2615, long: 106.8106 },
  { name: 'Jakarta Timur',   lat: -6.2250, long: 106.9004 },
  { name: 'Jakarta Utara',   lat: -6.1481, long: 106.8998 },
]

// ==================== KATEGORI MAKANAN ====================

const KATEGORI_MAKANAN = [
  'nasi goreng', 'nasi padang', 'nasi uduk', 'nasi kuning',
  'soto ayam', 'soto betawi', 'soto mie',
  'mie ayam', 'mie goreng', 'bakso', 'mie rebus',
  'ayam goreng', 'ayam bakar', 'ayam geprek', 'ayam penyet',
  'ikan bakar', 'seafood', 'udang', 'cumi',
  'rendang', 'gulai', 'opor ayam',
  'gado gado', 'ketoprak', 'lotek',
  'sate ayam', 'sate kambing', 'sate padang',
  'nasi bebek', 'bebek goreng', 'bebek bakar',
  'pecel lele', 'lele goreng',
  'warteg', 'nasi campur',
  'siomay', 'batagor', 'pempek',
  'martabak', 'terang bulan',
  'cireng', 'cilok', 'cuanki',
  'tahu goreng', 'tempe goreng',
  'roti bakar', 'pisang goreng',
  'sop buntut', 'sop iga', 'rawon',
  'tongseng', 'semur', 'sup ayam',
  'ramen', 'udon', 'pho',
  'es teler', 'es campur', 'es cendol',
  'boba', 'thai tea', 'kopi susu',
  'jus buah', 'smoothie',
  'es krim', 'gelato',
  'seblak', 'mie level',
  'pancake', 'waffle', 'crepes',
  'donut', 'roti manis',
]

// ==================== DATA EAT OUT ====================
// 100 item: 50 rating 4+, 50 rating 3+

const EAT_OUT_DATA = [
  // ===== 4+ RATING (50 item) =====
  { title: 'Nasi Goreng Spesial',    title_friendly: 'Nasi Goreng Spesial',    category: 'nasi goreng',      type_mood: 'lapar_banget', price: 25000,  rating: 4.5, score_pedas: 5, score_gurih: 8, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 3 },
  { title: 'Soto Betawi',            title_friendly: 'Soto Betawi',            category: 'soto betawi',      type_mood: 'lelah',        price: 35000,  rating: 4.5, score_pedas: 3, score_gurih: 9, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 4 },
  { title: 'Ayam Geprek',            title_friendly: 'Ayam Geprek',            category: 'ayam geprek',      type_mood: 'semangat',     price: 20000,  rating: 4.4, score_pedas: 8, score_gurih: 7, score_berkuah: 0, score_manis: 0, score_toleransi_aroma: 2 },
  { title: 'Rendang Sapi',           title_friendly: 'Rendang Sapi',           category: 'rendang',          type_mood: 'senang',       price: 45000,  rating: 4.7, score_pedas: 7, score_gurih: 9, score_berkuah: 2, score_manis: 1, score_toleransi_aroma: 5 },
  { title: 'Bakso Malang',           title_friendly: 'Bakso Malang',           category: 'bakso',            type_mood: 'santai',       price: 20000,  rating: 4.3, score_pedas: 4, score_gurih: 8, score_berkuah: 9, score_manis: 0, score_toleransi_aroma: 2 },
  { title: 'Gado-Gado Jakarta',      title_friendly: 'Gado-Gado Jakarta',      category: 'gado gado',        type_mood: 'santai',       price: 20000,  rating: 4.2, score_pedas: 2, score_gurih: 6, score_berkuah: 3, score_manis: 3, score_toleransi_aroma: 2 },
  { title: 'Sate Ayam Madura',       title_friendly: 'Sate Ayam Madura',       category: 'sate ayam',        type_mood: 'senang',       price: 30000,  rating: 4.4, score_pedas: 3, score_gurih: 7, score_berkuah: 2, score_manis: 5, score_toleransi_aroma: 3 },
  { title: 'Mie Ayam Bangka',        title_friendly: 'Mie Ayam Bangka',        category: 'mie ayam',         type_mood: 'santai',       price: 20000,  rating: 4.2, score_pedas: 2, score_gurih: 8, score_berkuah: 5, score_manis: 1, score_toleransi_aroma: 2 },
  { title: 'Nasi Padang',            title_friendly: 'Nasi Padang',            category: 'nasi padang',      type_mood: 'lapar_banget', price: 35000,  rating: 4.6, score_pedas: 6, score_gurih: 9, score_berkuah: 4, score_manis: 1, score_toleransi_aroma: 5 },
  { title: 'Pempek Palembang',       title_friendly: 'Pempek Palembang',       category: 'pempek',           type_mood: 'santai',       price: 25000,  rating: 4.3, score_pedas: 3, score_gurih: 6, score_berkuah: 4, score_manis: 2, score_toleransi_aroma: 4 },
  { title: 'Sop Buntut',             title_friendly: 'Sop Buntut',             category: 'sop buntut',       type_mood: 'lelah',        price: 65000,  rating: 4.5, score_pedas: 1, score_gurih: 9, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 5 },
  { title: 'Ayam Bakar Taliwang',    title_friendly: 'Ayam Bakar Taliwang',    category: 'ayam bakar',       type_mood: 'semangat',     price: 45000,  rating: 4.5, score_pedas: 8, score_gurih: 8, score_berkuah: 0, score_manis: 2, score_toleransi_aroma: 3 },
  { title: 'Ikan Bakar Jimbaran',    title_friendly: 'Ikan Bakar Jimbaran',    category: 'ikan bakar',       type_mood: 'senang',       price: 75000,  rating: 4.6, score_pedas: 4, score_gurih: 8, score_berkuah: 0, score_manis: 2, score_toleransi_aroma: 6 },
  { title: 'Seblak Bandung',         title_friendly: 'Seblak Bandung',         category: 'seblak',           type_mood: 'stress',       price: 20000,  rating: 4.1, score_pedas: 9, score_gurih: 7, score_berkuah: 7, score_manis: 0, score_toleransi_aroma: 3 },
  { title: 'Martabak Manis',         title_friendly: 'Martabak Manis',         category: 'martabak',         type_mood: 'senang',       price: 35000,  rating: 4.3, score_pedas: 0, score_gurih: 2, score_berkuah: 0, score_manis: 9, score_toleransi_aroma: 1 },
  { title: 'Martabak Telur',         title_friendly: 'Martabak Telur',         category: 'martabak',         type_mood: 'lapar_banget', price: 30000,  rating: 4.2, score_pedas: 3, score_gurih: 8, score_berkuah: 0, score_manis: 2, score_toleransi_aroma: 3 },
  { title: 'Rawon Surabaya',         title_friendly: 'Rawon Surabaya',         category: 'rawon',            type_mood: 'lelah',        price: 35000,  rating: 4.4, score_pedas: 4, score_gurih: 9, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 7 },
  { title: 'Ketoprak Jakarta',       title_friendly: 'Ketoprak Jakarta',       category: 'ketoprak',         type_mood: 'santai',       price: 15000,  rating: 4.1, score_pedas: 2, score_gurih: 5, score_berkuah: 3, score_manis: 3, score_toleransi_aroma: 2 },
  { title: 'Bebek Goreng',           title_friendly: 'Bebek Goreng',           category: 'bebek goreng',     type_mood: 'semangat',     price: 45000,  rating: 4.3, score_pedas: 5, score_gurih: 8, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 5 },
  { title: 'Pecel Lele',             title_friendly: 'Pecel Lele',             category: 'pecel lele',       type_mood: 'santai',       price: 20000,  rating: 4.0, score_pedas: 5, score_gurih: 7, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 4 },
  { title: 'Siomay Bandung',         title_friendly: 'Siomay Bandung',         category: 'siomay',           type_mood: 'santai',       price: 15000,  rating: 4.1, score_pedas: 3, score_gurih: 6, score_berkuah: 3, score_manis: 2, score_toleransi_aroma: 3 },
  { title: 'Batagor',                title_friendly: 'Batagor',                category: 'batagor',          type_mood: 'santai',       price: 15000,  rating: 4.0, score_pedas: 3, score_gurih: 6, score_berkuah: 2, score_manis: 2, score_toleransi_aroma: 3 },
  { title: 'Soto Ayam Lamongan',     title_friendly: 'Soto Ayam Lamongan',     category: 'soto ayam',        type_mood: 'lelah',        price: 20000,  rating: 4.3, score_pedas: 3, score_gurih: 8, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 3 },
  { title: 'Nasi Uduk Betawi',       title_friendly: 'Nasi Uduk Betawi',       category: 'nasi uduk',        type_mood: 'santai',       price: 20000,  rating: 4.2, score_pedas: 2, score_gurih: 7, score_berkuah: 1, score_manis: 2, score_toleransi_aroma: 3 },
  { title: 'Gulai Kambing',          title_friendly: 'Gulai Kambing',          category: 'gulai',            type_mood: 'lapar_banget', price: 45000,  rating: 4.4, score_pedas: 5, score_gurih: 9, score_berkuah: 8, score_manis: 1, score_toleransi_aroma: 7 },
  { title: 'Tongseng Kambing',       title_friendly: 'Tongseng Kambing',       category: 'tongseng',         type_mood: 'lapar_banget', price: 40000,  rating: 4.3, score_pedas: 6, score_gurih: 8, score_berkuah: 7, score_manis: 2, score_toleransi_aroma: 7 },
  { title: 'Es Teler',               title_friendly: 'Es Teler',               category: 'es teler',         type_mood: 'senang',       price: 15000,  rating: 4.2, score_pedas: 0, score_gurih: 0, score_berkuah: 5, score_manis: 8, score_toleransi_aroma: 1 },
  { title: 'Kopi Susu Kekinian',     title_friendly: 'Kopi Susu Kekinian',     category: 'kopi susu',        type_mood: 'semangat',     price: 20000,  rating: 4.4, score_pedas: 0, score_gurih: 1, score_berkuah: 5, score_manis: 6, score_toleransi_aroma: 1 },
  { title: 'Boba Milk Tea',          title_friendly: 'Boba Milk Tea',          category: 'boba',             type_mood: 'senang',       price: 25000,  rating: 4.3, score_pedas: 0, score_gurih: 0, score_berkuah: 6, score_manis: 8, score_toleransi_aroma: 1 },
  { title: 'Nasi Goreng Seafood',    title_friendly: 'Nasi Goreng Seafood',    category: 'nasi goreng',      type_mood: 'lapar_banget', price: 40000,  rating: 4.4, score_pedas: 4, score_gurih: 8, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 5 },
  { title: 'Udang Saus Tiram',       title_friendly: 'Udang Saus Tiram',       category: 'seafood',          type_mood: 'senang',       price: 65000,  rating: 4.5, score_pedas: 3, score_gurih: 9, score_berkuah: 2, score_manis: 3, score_toleransi_aroma: 6 },
  { title: 'Cumi Goreng Tepung',     title_friendly: 'Cumi Goreng Tepung',     category: 'seafood',          type_mood: 'senang',       price: 55000,  rating: 4.3, score_pedas: 2, score_gurih: 8, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 5 },
  { title: 'Opor Ayam',              title_friendly: 'Opor Ayam',              category: 'opor ayam',        type_mood: 'senang',       price: 30000,  rating: 4.2, score_pedas: 1, score_gurih: 8, score_berkuah: 7, score_manis: 2, score_toleransi_aroma: 4 },
  { title: 'Nasi Kuning',            title_friendly: 'Nasi Kuning',            category: 'nasi kuning',      type_mood: 'senang',       price: 20000,  rating: 4.1, score_pedas: 2, score_gurih: 7, score_berkuah: 1, score_manis: 2, score_toleransi_aroma: 3 },
  { title: 'Mie Goreng Jawa',        title_friendly: 'Mie Goreng Jawa',        category: 'mie goreng',       type_mood: 'santai',       price: 20000,  rating: 4.2, score_pedas: 4, score_gurih: 7, score_berkuah: 0, score_manis: 2, score_toleransi_aroma: 2 },
  { title: 'Ramen Jepang',           title_friendly: 'Ramen Jepang',           category: 'ramen',            type_mood: 'lelah',        price: 55000,  rating: 4.5, score_pedas: 3, score_gurih: 9, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 4 },
  { title: 'Sate Padang',            title_friendly: 'Sate Padang',            category: 'sate padang',      type_mood: 'semangat',     price: 30000,  rating: 4.3, score_pedas: 7, score_gurih: 8, score_berkuah: 5, score_manis: 1, score_toleransi_aroma: 5 },
  { title: 'Pisang Goreng Keju',     title_friendly: 'Pisang Goreng Keju',     category: 'pisang goreng',    type_mood: 'santai',       price: 15000,  rating: 4.1, score_pedas: 0, score_gurih: 2, score_berkuah: 0, score_manis: 8, score_toleransi_aroma: 1 },
  { title: 'Es Cendol',              title_friendly: 'Es Cendol',              category: 'es cendol',        type_mood: 'santai',       price: 10000,  rating: 4.0, score_pedas: 0, score_gurih: 1, score_berkuah: 7, score_manis: 8, score_toleransi_aroma: 1 },
  { title: 'Waffle Nutella',         title_friendly: 'Waffle Nutella',         category: 'waffle',           type_mood: 'senang',       price: 30000,  rating: 4.3, score_pedas: 0, score_gurih: 1, score_berkuah: 0, score_manis: 9, score_toleransi_aroma: 1 },
  { title: 'Pancake Matcha',         title_friendly: 'Pancake Matcha',         category: 'pancake',          type_mood: 'senang',       price: 35000,  rating: 4.2, score_pedas: 0, score_gurih: 1, score_berkuah: 0, score_manis: 8, score_toleransi_aroma: 1 },
  { title: 'Roti Bakar Surikaya',    title_friendly: 'Roti Bakar Surikaya',    category: 'roti bakar',       type_mood: 'santai',       price: 15000,  rating: 4.1, score_pedas: 0, score_gurih: 2, score_berkuah: 0, score_manis: 7, score_toleransi_aroma: 1 },
  { title: 'Ayam Penyet',            title_friendly: 'Ayam Penyet',            category: 'ayam penyet',      type_mood: 'semangat',     price: 25000,  rating: 4.2, score_pedas: 7, score_gurih: 7, score_berkuah: 0, score_manis: 0, score_toleransi_aroma: 3 },
  { title: 'Cireng Isi',             title_friendly: 'Cireng Isi',             category: 'cireng',           type_mood: 'santai',       price: 10000,  rating: 4.0, score_pedas: 4, score_gurih: 6, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 2 },
  { title: 'Sop Iga Sapi',           title_friendly: 'Sop Iga Sapi',           category: 'sop iga',          type_mood: 'lelah',        price: 65000,  rating: 4.5, score_pedas: 2, score_gurih: 9, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 5 },
  { title: 'Nasi Bebek',             title_friendly: 'Nasi Bebek',             category: 'nasi bebek',       type_mood: 'lapar_banget', price: 40000,  rating: 4.2, score_pedas: 5, score_gurih: 8, score_berkuah: 1, score_manis: 1, score_toleransi_aroma: 6 },
  { title: 'Semur Jengkol',          title_friendly: 'Semur Jengkol',          category: 'semur',            type_mood: 'lapar_banget', price: 20000,  rating: 4.0, score_pedas: 3, score_gurih: 8, score_berkuah: 3, score_manis: 3, score_toleransi_aroma: 9 },
  { title: 'Tahu Goreng Crispy',     title_friendly: 'Tahu Goreng Crispy',     category: 'tahu goreng',      type_mood: 'santai',       price: 10000,  rating: 4.0, score_pedas: 2, score_gurih: 6, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 2 },
  { title: 'Jus Alpukat',            title_friendly: 'Jus Alpukat',            category: 'jus buah',         type_mood: 'santai',       price: 15000,  rating: 4.1, score_pedas: 0, score_gurih: 0, score_berkuah: 7, score_manis: 6, score_toleransi_aroma: 1 },
  { title: 'Gelato Artisan',         title_friendly: 'Gelato Artisan',         category: 'gelato',           type_mood: 'senang',       price: 40000,  rating: 4.4, score_pedas: 0, score_gurih: 0, score_berkuah: 0, score_manis: 9, score_toleransi_aroma: 1 },

  // ===== 3+ RATING (50 item) =====
  { title: 'Warteg Nusantara',       title_friendly: 'Warteg Nusantara',       category: 'warteg',           type_mood: 'lapar_banget', price: 15000,  rating: 3.8, score_pedas: 4, score_gurih: 7, score_berkuah: 4, score_manis: 2, score_toleransi_aroma: 4 },
  { title: 'Nasi Campur Bali',       title_friendly: 'Nasi Campur Bali',       category: 'nasi campur',      type_mood: 'lapar_banget', price: 25000,  rating: 3.9, score_pedas: 5, score_gurih: 8, score_berkuah: 2, score_manis: 2, score_toleransi_aroma: 5 },
  { title: 'Mie Rebus Medan',        title_friendly: 'Mie Rebus Medan',        category: 'mie rebus',        type_mood: 'santai',       price: 20000,  rating: 3.7, score_pedas: 3, score_gurih: 7, score_berkuah: 8, score_manis: 2, score_toleransi_aroma: 3 },
  { title: 'Cilok Bumbu Kacang',     title_friendly: 'Cilok Bumbu Kacang',     category: 'cilok',            type_mood: 'santai',       price: 10000,  rating: 3.8, score_pedas: 3, score_gurih: 5, score_berkuah: 2, score_manis: 2, score_toleransi_aroma: 2 },
  { title: 'Thai Tea Original',      title_friendly: 'Thai Tea Original',      category: 'thai tea',         type_mood: 'senang',       price: 15000,  rating: 3.9, score_pedas: 0, score_gurih: 0, score_berkuah: 6, score_manis: 7, score_toleransi_aroma: 1 },
  { title: 'Soto Mie Bogor',         title_friendly: 'Soto Mie Bogor',         category: 'soto mie',         type_mood: 'lelah',        price: 20000,  rating: 3.8, score_pedas: 3, score_gurih: 7, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 3 },
  { title: 'Cuanki',                 title_friendly: 'Cuanki',                 category: 'cuanki',           type_mood: 'santai',       price: 12000,  rating: 3.7, score_pedas: 3, score_gurih: 6, score_berkuah: 8, score_manis: 1, score_toleransi_aroma: 3 },
  { title: 'Tempe Mendoan',          title_friendly: 'Tempe Mendoan',          category: 'tempe goreng',     type_mood: 'santai',       price: 8000,   rating: 3.8, score_pedas: 2, score_gurih: 5, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 2 },
  { title: 'Donut Glazed',           title_friendly: 'Donut Glazed',           category: 'donut',            type_mood: 'senang',       price: 15000,  rating: 3.9, score_pedas: 0, score_gurih: 1, score_berkuah: 0, score_manis: 8, score_toleransi_aroma: 1 },
  { title: 'Roti Manis Coklat',      title_friendly: 'Roti Manis Coklat',      category: 'roti manis',       type_mood: 'santai',       price: 10000,  rating: 3.7, score_pedas: 0, score_gurih: 1, score_berkuah: 0, score_manis: 8, score_toleransi_aroma: 1 },
  { title: 'Es Campur',              title_friendly: 'Es Campur',              category: 'es campur',        type_mood: 'senang',       price: 12000,  rating: 3.8, score_pedas: 0, score_gurih: 0, score_berkuah: 6, score_manis: 8, score_toleransi_aroma: 1 },
  { title: 'Mie Level',              title_friendly: 'Mie Level',              category: 'mie level',        type_mood: 'stress',       price: 20000,  rating: 3.7, score_pedas: 9, score_gurih: 6, score_berkuah: 3, score_manis: 0, score_toleransi_aroma: 2 },
  { title: 'Nasi Goreng Kampung',    title_friendly: 'Nasi Goreng Kampung',    category: 'nasi goreng',      type_mood: 'lapar_banget', price: 15000,  rating: 3.8, score_pedas: 4, score_gurih: 7, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 3 },
  { title: 'Sate Kambing Muda',      title_friendly: 'Sate Kambing',           category: 'sate kambing',     type_mood: 'senang',       price: 40000,  rating: 3.9, score_pedas: 2, score_gurih: 8, score_berkuah: 1, score_manis: 3, score_toleransi_aroma: 7 },
  { title: 'Smoothie Mangga',        title_friendly: 'Smoothie Mangga',        category: 'smoothie',         type_mood: 'semangat',     price: 20000,  rating: 3.8, score_pedas: 0, score_gurih: 0, score_berkuah: 7, score_manis: 7, score_toleransi_aroma: 1 },
  { title: 'Sup Ayam Kampung',       title_friendly: 'Sup Ayam Kampung',       category: 'sup ayam',         type_mood: 'lelah',        price: 25000,  rating: 3.7, score_pedas: 1, score_gurih: 7, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 3 },
  { title: 'Crepes Strawberry',      title_friendly: 'Crepes Strawberry',      category: 'crepes',           type_mood: 'senang',       price: 20000,  rating: 3.9, score_pedas: 0, score_gurih: 1, score_berkuah: 0, score_manis: 9, score_toleransi_aroma: 1 },
  { title: 'Ayam Goreng Kremes',     title_friendly: 'Ayam Goreng Kremes',     category: 'ayam goreng',      type_mood: 'lapar_banget', price: 25000,  rating: 3.8, score_pedas: 3, score_gurih: 8, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 3 },
  { title: 'Es Krim Lokal',          title_friendly: 'Es Krim Lokal',          category: 'es krim',          type_mood: 'senang',       price: 10000,  rating: 3.7, score_pedas: 0, score_gurih: 0, score_berkuah: 0, score_manis: 9, score_toleransi_aroma: 1 },
  { title: 'Lele Goreng Sambel',     title_friendly: 'Lele Goreng Sambel',     category: 'lele goreng',      type_mood: 'santai',       price: 18000,  rating: 3.8, score_pedas: 6, score_gurih: 7, score_berkuah: 0, score_manis: 0, score_toleransi_aroma: 5 },
  { title: 'Pho Vietnam',            title_friendly: 'Pho Vietnam',            category: 'pho',              type_mood: 'lelah',        price: 45000,  rating: 3.9, score_pedas: 2, score_gurih: 8, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 4 },
  { title: 'Udon Jepang',            title_friendly: 'Udon Jepang',            category: 'udon',             type_mood: 'lelah',        price: 50000,  rating: 3.8, score_pedas: 1, score_gurih: 7, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 2 },
  { title: 'Nasi Kotak Pedas',       title_friendly: 'Nasi Kotak Pedas',       category: 'nasi kotak pedas', type_mood: 'stress',       price: 20000,  rating: 3.7, score_pedas: 8, score_gurih: 6, score_berkuah: 1, score_manis: 0, score_toleransi_aroma: 2 },
  { title: 'Jus Jeruk Segar',        title_friendly: 'Jus Jeruk Segar',        category: 'jus buah',         type_mood: 'semangat',     price: 12000,  rating: 3.8, score_pedas: 0, score_gurih: 0, score_berkuah: 7, score_manis: 6, score_toleransi_aroma: 1 },
  { title: 'Terang Bulan',           title_friendly: 'Terang Bulan',           category: 'terang bulan',     type_mood: 'senang',       price: 25000,  rating: 3.9, score_pedas: 0, score_gurih: 2, score_berkuah: 0, score_manis: 8, score_toleransi_aroma: 1 },
  { title: 'Mie Goreng Seafood',     title_friendly: 'Mie Goreng Seafood',     category: 'mie goreng',       type_mood: 'lapar_banget', price: 35000,  rating: 3.8, score_pedas: 4, score_gurih: 8, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 5 },
  { title: 'Bebek Bakar Madu',       title_friendly: 'Bebek Bakar Madu',       category: 'bebek bakar',      type_mood: 'senang',       price: 50000,  rating: 3.9, score_pedas: 3, score_gurih: 7, score_berkuah: 0, score_manis: 5, score_toleransi_aroma: 5 },
  { title: 'Sate Maranggi',          title_friendly: 'Sate Maranggi',          category: 'sate ayam',        type_mood: 'senang',       price: 30000,  rating: 3.7, score_pedas: 2, score_gurih: 7, score_berkuah: 1, score_manis: 5, score_toleransi_aroma: 4 },
  { title: 'Semur Daging',           title_friendly: 'Semur Daging',           category: 'semur',            type_mood: 'lelah',        price: 35000,  rating: 3.8, score_pedas: 2, score_gurih: 8, score_berkuah: 4, score_manis: 4, score_toleransi_aroma: 4 },
  { title: 'Kolak Pisang',           title_friendly: 'Kolak Pisang',           category: 'es cendol',        type_mood: 'senang',       price: 10000,  rating: 3.7, score_pedas: 0, score_gurih: 1, score_berkuah: 7, score_manis: 8, score_toleransi_aroma: 2 },
  { title: 'Nasi Goreng Pete',       title_friendly: 'Nasi Goreng Pete',       category: 'nasi goreng',      type_mood: 'lapar_banget', price: 20000,  rating: 3.6, score_pedas: 5, score_gurih: 7, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 8 },
  { title: 'Lotek',                  title_friendly: 'Lotek',                  category: 'lotek',            type_mood: 'santai',       price: 15000,  rating: 3.7, score_pedas: 2, score_gurih: 5, score_berkuah: 3, score_manis: 3, score_toleransi_aroma: 3 },
  { title: 'Tahu Tek',               title_friendly: 'Tahu Tek',               category: 'tahu goreng',      type_mood: 'santai',       price: 12000,  rating: 3.6, score_pedas: 3, score_gurih: 5, score_berkuah: 2, score_manis: 2, score_toleransi_aroma: 4 },
  { title: 'Ayam Pop',               title_friendly: 'Ayam Pop',               category: 'ayam goreng',      type_mood: 'lapar_banget', price: 30000,  rating: 3.8, score_pedas: 1, score_gurih: 6, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 2 },
  { title: 'Sup Konro',              title_friendly: 'Sup Konro',              category: 'sop iga',          type_mood: 'lapar_banget', price: 55000,  rating: 3.9, score_pedas: 3, score_gurih: 9, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 6 },
  { title: 'Karedok',                title_friendly: 'Karedok',                category: 'gado gado',        type_mood: 'santai',       price: 15000,  rating: 3.6, score_pedas: 3, score_gurih: 5, score_berkuah: 2, score_manis: 2, score_toleransi_aroma: 3 },
  { title: 'Nasi Liwet',             title_friendly: 'Nasi Liwet',             category: 'nasi campur',      type_mood: 'senang',       price: 25000,  rating: 3.8, score_pedas: 3, score_gurih: 7, score_berkuah: 2, score_manis: 2, score_toleransi_aroma: 3 },
  { title: 'Pisang Nugget',          title_friendly: 'Pisang Nugget',          category: 'pisang goreng',    type_mood: 'santai',       price: 20000,  rating: 3.7, score_pedas: 0, score_gurih: 2, score_berkuah: 0, score_manis: 8, score_toleransi_aroma: 1 },
  { title: 'Wedang Jahe',            title_friendly: 'Wedang Jahe',            category: 'jus buah',         type_mood: 'lelah',        price: 10000,  rating: 3.7, score_pedas: 2, score_gurih: 1, score_berkuah: 7, score_manis: 4, score_toleransi_aroma: 3 },
  { title: 'Mie Kocok Bandung',      title_friendly: 'Mie Kocok Bandung',      category: 'mie rebus',        type_mood: 'lelah',        price: 20000,  rating: 3.8, score_pedas: 2, score_gurih: 7, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 5 },
  { title: 'Cakwe',                  title_friendly: 'Cakwe',                  category: 'tahu goreng',      type_mood: 'santai',       price: 8000,   rating: 3.6, score_pedas: 1, score_gurih: 5, score_berkuah: 0, score_manis: 2, score_toleransi_aroma: 2 },
  { title: 'Gulai Tunjang',          title_friendly: 'Gulai Tunjang',          category: 'gulai',            type_mood: 'lapar_banget', price: 40000,  rating: 3.8, score_pedas: 5, score_gurih: 9, score_berkuah: 8, score_manis: 1, score_toleransi_aroma: 8 },
  { title: 'Laksa',                  title_friendly: 'Laksa',                  category: 'soto betawi',      type_mood: 'lelah',        price: 30000,  rating: 3.7, score_pedas: 4, score_gurih: 8, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 5 },
  { title: 'Rujak Cingur',           title_friendly: 'Rujak Cingur',           category: 'gado gado',        type_mood: 'santai',       price: 20000,  rating: 3.6, score_pedas: 4, score_gurih: 6, score_berkuah: 2, score_manis: 3, score_toleransi_aroma: 8 },
  { title: 'Empal Gentong',          title_friendly: 'Empal Gentong',          category: 'gulai',            type_mood: 'lapar_banget', price: 30000,  rating: 3.8, score_pedas: 4, score_gurih: 8, score_berkuah: 8, score_manis: 1, score_toleransi_aroma: 6 },
  { title: 'Soto Banjar',            title_friendly: 'Soto Banjar',            category: 'soto ayam',        type_mood: 'lelah',        price: 25000,  rating: 3.7, score_pedas: 2, score_gurih: 7, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 3 },
  { title: 'Kwetiau Goreng',         title_friendly: 'Kwetiau Goreng',         category: 'mie goreng',       type_mood: 'lapar_banget', price: 25000,  rating: 3.8, score_pedas: 3, score_gurih: 8, score_berkuah: 0, score_manis: 1, score_toleransi_aroma: 4 },
  { title: 'Bubur Ayam',             title_friendly: 'Bubur Ayam',             category: 'sup ayam',         type_mood: 'lelah',        price: 15000,  rating: 3.7, score_pedas: 2, score_gurih: 6, score_berkuah: 9, score_manis: 1, score_toleransi_aroma: 2 },
  { title: 'Nasi Pecel',             title_friendly: 'Nasi Pecel',             category: 'gado gado',        type_mood: 'santai',       price: 15000,  rating: 3.6, score_pedas: 3, score_gurih: 5, score_berkuah: 2, score_manis: 2, score_toleransi_aroma: 3 },
]

// ==================== HELPERS (private) ====================

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

async function downloadPhoto(photoUrl: string): Promise<string | null> {
  try {
    const response = await axios.get(photoUrl, { responseType: 'arraybuffer', timeout: 15000 })
    const ext      = response.headers['content-type']?.includes('png') ? 'png' : 'jpg'
    const filename = `${uuidv4()}.${ext}`
    const dir      = path.join(process.cwd(), 'uploads', 'restaurant')
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, filename), response.data)
    return `/uploads/restaurant/${filename}`
  } catch { return null }
}

async function searchEatOutPhoto(title: string): Promise<string | null> {
  try {
    const res = await axios.get(`${BASE_URL}/textsearch/json`, {
      params: { query: `${title} makanan Indonesia`, type: 'food', key: GOOGLE_API_KEY, language: 'id' },
      timeout: 10000,
    })
    if (res.data.status !== 'OK') return null
    const photoRef = res.data.results?.[0]?.photos?.[0]?.photo_reference
    if (!photoRef) return null
    const photoUrl = `${BASE_URL}/photo?maxwidth=400&photo_reference=${photoRef}&key=${GOOGLE_API_KEY}`
    const photo    = await axios.get(photoUrl, { responseType: 'arraybuffer', timeout: 15000 })
    const ext      = photo.headers['content-type']?.includes('png') ? 'png' : 'jpg'
    const filename = `${uuidv4()}.${ext}`
    const dir      = path.join(process.cwd(), 'uploads', 'eat-out')
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, filename), photo.data)
    return `/uploads/eat-out/${filename}`
  } catch { return null }
}

async function fetchNearbyRestaurants(keyword: string, lat: number, long: number, minRating: number) {
  try {
    const res = await axios.get(`${BASE_URL}/nearbysearch/json`, {
      params: { location: `${lat},${long}`, radius: 3000, keyword, type: 'restaurant', key: GOOGLE_API_KEY, language: 'id' },
      timeout: 10000,
    })
    if (res.data.status !== 'OK' && res.data.status !== 'ZERO_RESULTS') return []
    return (res.data.results ?? [])
      .filter((r: any) => r.business_status === 'OPERATIONAL' && (r.rating ?? 0) >= minRating)
      .slice(0, 3)
  } catch { return [] }
}

// ==================== EXPORTED FUNCTION ====================

export async function seedDkiJakarta(prisma: PrismaClient) {
  const MAX_REQUESTS  = 780
  let requestCount    = 0
  let eatOutSeeded    = 0
  let restaurantCount = 0

  // ----- STEP 1: Seed EatOut -----
  console.log('   → Seeding eat_outs...')

  for (const item of EAT_OUT_DATA) {
    const existing = await prisma.eatOut.findFirst({ where: { title: item.title, deleted_at: null } })
    if (existing) continue

    const imageUrl = await searchEatOutPhoto(item.title)
    await delay(300)

    await prisma.eatOut.create({
      data: {
        title:                 item.title,
        title_friendly:        item.title_friendly,
        category:              item.category,
        type_mood:             item.type_mood,
        price:                 item.price,
        rating:                item.rating,
        image_url:             imageUrl,
        score_pedas:           item.score_pedas,
        score_gurih:           item.score_gurih,
        score_berkuah:         item.score_berkuah,
        score_manis:           item.score_manis,
        score_toleransi_aroma: item.score_toleransi_aroma,
        is_halal:              true,
        is_top_rating:         item.rating >= 4.0,
      },
    })

    eatOutSeeded++
  }

  console.log(`   ✓ ${eatOutSeeded} eat_outs seeded`)

  // ----- STEP 2: Seed Restaurant per Kota per Kategori -----
  console.log('   → Seeding restaurants per kota DKI Jakarta...')

  outerLoop:
  for (const kota of KOTA_DKI) {
    for (const kategori of KATEGORI_MAKANAN) {
      if (requestCount >= MAX_REQUESTS) {
        console.log(`   ⚠️  Batas ${MAX_REQUESTS} request tercapai. Jalankan ulang besok untuk melanjutkan.`)
        break outerLoop
      }

      const [results4, results3] = await Promise.all([
        fetchNearbyRestaurants(kategori, kota.lat, kota.long, 4.0),
        fetchNearbyRestaurants(kategori, kota.lat, kota.long, 3.0),
      ])
      requestCount += 2
      await delay(400)

      for (const r of [...results4, ...results3]) {
        if (!r.place_id) continue

        const existing = await prisma.restaurant.findUnique({ where: { google_place_id: r.place_id } })
        if (existing) continue

        let imageUrl: string | null = null
        if (r.photos?.[0]?.photo_reference) {
          const googlePhotoUrl = `${BASE_URL}/photo?maxwidth=400&photo_reference=${r.photos[0].photo_reference}&key=${GOOGLE_API_KEY}`
          imageUrl = await downloadPhoto(googlePhotoUrl)
          await delay(200)
        }

        const restaurant = await prisma.restaurant.create({
          data: {
            name:            r.name,
            address:         r.vicinity ?? '',
            open_hours:      r.opening_hours?.open_now ? 'Buka' : 'Tidak diketahui',
            lat:             r.geometry.location.lat,
            long:            r.geometry.location.lng,
            google_maps_url: `https://www.google.com/maps/place/?q=place_id:${r.place_id}`,
            google_place_id: r.place_id,
            rating:          r.rating ?? 0,
            image_url:       imageUrl,
          },
        })

        const eatOut = await prisma.eatOut.findFirst({
          where: { category: { contains: kategori }, deleted_at: null },
        })
        if (eatOut) {
          await prisma.eatOutRestaurant.upsert({
            where:  { eat_out_id_restaurant_id: { eat_out_id: eatOut.id, restaurant_id: restaurant.id } },
            create: { eat_out_id: eatOut.id, restaurant_id: restaurant.id },
            update: {},
          })
        }

        restaurantCount++
      }
    }
  }

  console.log(`   ✓ ${restaurantCount} restaurants seeded`)
  console.log(`   ✓ Total Google API requests: ${requestCount}/${MAX_REQUESTS}`)
  console.log(`   ⚠️  Turunkan quota kembali ke 50/hari setelah seeding selesai!`)
}