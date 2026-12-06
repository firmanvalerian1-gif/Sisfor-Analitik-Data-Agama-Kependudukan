// src/data/religionConfig.js

export const RELIGIONS = [
  {
    id: 'islam',
    name: 'Islam',
    slug: 'islam',
    shortName: 'Islam',
    rumahIbadahName: 'Masjid',
    color: '#059669', // Emerald
    colorLight: '#ECFDF5',
    colorBorder: '#A7F3D0',
    colorGlow: 'rgba(5, 150, 105, 0.25)',
    description: 'Pemeluk agama Islam merupakan mayoritas penduduk Indonesia dengan jaringan masjid negara, raya, agung, besar, jami, dan musala yang tersebar di seluruh nusantara.',
    tipologiOrder: [
      'Masjid Negara',
      'Masjid Nasional',
      'Masjid Raya',
      'Masjid Agung',
      'Masjid Besar',
      'Masjid Jami',
      'Masjid Bersejarah',
      'Masjid Tempat Publik',
      'Lainnya'
    ],
    symbol: 'mosque'
  },
  {
    id: 'kristen',
    name: 'Kristen',
    slug: 'kristen',
    shortName: 'Kristen',
    rumahIbadahName: 'Gereja Kristen',
    color: '#2563EB', // Royal Blue
    colorLight: '#EFF6FF',
    colorBorder: '#BFDBFE',
    colorGlow: 'rgba(37, 99, 235, 0.25)',
    description: 'Pemeluk agama Kristen (Protestan) tersebar di seluruh Indonesia dengan ribuan gereja jemaat yang melayani peribadatan mingguan dan pembinaan umat.',
    tipologiOrder: [
      'Gereja Kristen',
      'Lainnya'
    ],
    symbol: 'church-protestant'
  },
  {
    id: 'katolik',
    name: 'Katolik',
    slug: 'katolik',
    shortName: 'Katolik',
    rumahIbadahName: 'Gereja Katolik',
    color: '#7C3AED', // Violet / Indigo
    colorLight: '#F5F3FF',
    colorBorder: '#DDD6FE',
    colorGlow: 'rgba(124, 58, 237, 0.25)',
    description: 'Pemeluk agama Katolik diorganisasikan dalam hierarki keuskupan dengan fasilitas peribadatan terbagi atas Katedral Keuskupan, Paroki, Stasi, dan Kapel biara.',
    tipologiOrder: [
      'Gereja Katolik Katedral',
      'Gereja Katolik Paroki',
      'Gereja Katolik Stasi',
      'Gereja Katolik Kapel',
      'Lainnya'
    ],
    symbol: 'cathedral'
  },
  {
    id: 'hindu',
    name: 'Hindu',
    slug: 'hindu',
    shortName: 'Hindu',
    rumahIbadahName: 'Pura',
    color: '#D97706', // Warm Amber
    colorLight: '#FFFBEB',
    colorBorder: '#FDE68A',
    colorGlow: 'rgba(217, 119, 6, 0.25)',
    description: 'Pemeluk agama Hindu di Indonesia, mayoritas berpusat di Bali dan kantong-kantong di Nusantara, beribadah di Pura Kahyangan Jagat, Dang Kahyangan, dan Pura Swagina.',
    tipologiOrder: [
      'Pura',
      'Lainnya'
    ],
    symbol: 'pura'
  },
  {
    id: 'buddha',
    name: 'Buddha',
    slug: 'buddha',
    shortName: 'Buddha',
    rumahIbadahName: 'Vihara',
    color: '#CA8A04', // Golden Yellow
    colorLight: '#FEFCE8',
    colorBorder: '#FEF08A',
    colorGlow: 'rgba(202, 138, 4, 0.25)',
    description: 'Pemeluk agama Buddha menyelenggarakan kebaktian dan meditasi di Maha Vihara, Vihara, Arama, Kuil, serta Cetiya dan Kelenteng Buddha.',
    tipologiOrder: [
      'Maha Vihara Vihara Arama Kuil',
      'Cetiya',
      'Kelenteng Buddha',
      'Lainnya'
    ],
    symbol: 'lotus'
  },
  {
    id: 'konghucu',
    name: 'Konghucu',
    slug: 'konghucu',
    shortName: 'Konghucu',
    rumahIbadahName: 'Kelenteng',
    color: '#DC2626', // Crimson Red
    colorLight: '#FEF2F2',
    colorBorder: '#FECACA',
    colorGlow: 'rgba(220, 38, 38, 0.25)',
    description: 'Pemeluk agama Konghucu menyelenggarakan peribadatan dan kebajikan moral di Kelenteng, Litang, Miao, dan Xuetang (tempat pengajaran kitab suci).',
    tipologiOrder: [
      'Kelenteng',
      'Litang',
      'Miao',
      'Xuetang',
      'Lainnya'
    ],
    symbol: 'kelenteng'
  }
];

export const WILAYAH_LIST = [
  'Jawa',
  'Sumatera',
  'Sulawesi & Maluku',
  'Bali, NTB & NTT',
  'Kalimantan & Papua'
];

export const WILAYAH_MAP = {
  'DKI Jakarta': 'Jawa',
  'Jawa Barat': 'Jawa',
  'Jawa Tengah': 'Jawa',
  'DI Yogyakarta': 'Jawa',
  'Jawa Timur': 'Jawa',
  'Banten': 'Jawa',
  'Aceh': 'Sumatera',
  'Sumatera Utara': 'Sumatera',
  'Sumatera Barat': 'Sumatera',
  'Riau': 'Sumatera',
  'Jambi': 'Sumatera',
  'Sumatera Selatan': 'Sumatera',
  'Bengkulu': 'Sumatera',
  'Lampung': 'Sumatera',
  'Kep. Bangka Belitung': 'Sumatera',
  'Kepulauan Riau': 'Sumatera',
  'Sulawesi Utara': 'Sulawesi & Maluku',
  'Sulawesi Tengah': 'Sulawesi & Maluku',
  'Sulawesi Selatan': 'Sulawesi & Maluku',
  'Sulawesi Tenggara': 'Sulawesi & Maluku',
  'Gorontalo': 'Sulawesi & Maluku',
  'Sulawesi Barat': 'Sulawesi & Maluku',
  'Maluku': 'Sulawesi & Maluku',
  'Maluku Utara': 'Sulawesi & Maluku',
  'Bali': 'Bali, NTB & NTT',
  'Nusa Tenggara Barat': 'Bali, NTB & NTT',
  'Nusa Tenggara Timur': 'Bali, NTB & NTT',
  'Kalimantan Barat': 'Kalimantan & Papua',
  'Kalimantan Tengah': 'Kalimantan & Papua',
  'Kalimantan Selatan': 'Kalimantan & Papua',
  'Kalimantan Timur': 'Kalimantan & Papua',
  'Kalimantan Utara': 'Kalimantan & Papua',
  'Papua': 'Kalimantan & Papua',
  'Papua Barat': 'Kalimantan & Papua'
};

export const YEARS = [2021, 2022, 2023, 2024, 2025];
