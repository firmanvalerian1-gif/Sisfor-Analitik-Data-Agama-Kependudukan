// src/data/provinceGeo.js

// 34 Indonesian Provinces with geographical coordinates and SVG map positions
// Viewport: 960 x 420
// Longitude: ~95°E - 141°E -> X projection
// Latitude: ~6°N - 11°S -> Y projection

export const PROVINCES_GEO = [
  { id: '11', name: 'Aceh', capital: 'Banda Aceh', lon: 95.32, lat: 5.55, x: 62, y: 78, wilayah: 'Sumatera' },
  { id: '12', name: 'Sumatera Utara', capital: 'Medan', lon: 98.67, lat: 3.59, x: 128, y: 122, wilayah: 'Sumatera' },
  { id: '13', name: 'Sumatera Barat', capital: 'Padang', lon: 100.35, lat: -0.95, x: 162, y: 228, wilayah: 'Sumatera' },
  { id: '14', name: 'Riau', capital: 'Pekanbaru', lon: 101.44, lat: 0.53, x: 184, y: 194, wilayah: 'Sumatera' },
  { id: '15', name: 'Jambi', capital: 'Jambi', lon: 103.61, lat: -1.61, x: 228, y: 242, wilayah: 'Sumatera' },
  { id: '16', name: 'Sumatera Selatan', capital: 'Palembang', lon: 104.75, lat: -2.99, x: 252, y: 272, wilayah: 'Sumatera' },
  { id: '17', name: 'Bengkulu', capital: 'Bengkulu', lon: 102.26, lat: -3.80, x: 201, y: 290, wilayah: 'Sumatera' },
  { id: '18', name: 'Lampung', capital: 'Bandar Lampung', lon: 105.26, lat: -5.45, x: 262, y: 326, wilayah: 'Sumatera' },
  { id: '19', name: 'Kep. Bangka Belitung', capital: 'Pangkal Pinang', lon: 106.11, lat: -2.13, x: 279, y: 253, wilayah: 'Sumatera' },
  { id: '21', name: 'Kepulauan Riau', capital: 'Tanjung Pinang', lon: 104.45, lat: 0.91, x: 246, y: 185, wilayah: 'Sumatera' },
  { id: '31', name: 'DKI Jakarta', capital: 'Jakarta', lon: 106.84, lat: -6.21, x: 294, y: 342, wilayah: 'Jawa' },
  { id: '32', name: 'Jawa Barat', capital: 'Bandung', lon: 107.61, lat: -6.91, x: 310, y: 358, wilayah: 'Jawa' },
  { id: '33', name: 'Jawa Tengah', capital: 'Semarang', lon: 110.42, lat: -7.00, x: 366, y: 360, wilayah: 'Jawa' },
  { id: '34', name: 'DI Yogyakarta', capital: 'Yogyakarta', lon: 110.37, lat: -7.80, x: 365, y: 378, wilayah: 'Jawa' },
  { id: '35', name: 'Jawa Timur', capital: 'Surabaya', lon: 112.75, lat: -7.25, x: 412, y: 366, wilayah: 'Jawa' },
  { id: '36', name: 'Banten', capital: 'Serang', lon: 106.15, lat: -6.12, x: 280, y: 340, wilayah: 'Jawa' },
  { id: '51', name: 'Bali', capital: 'Denpasar', lon: 115.21, lat: -8.65, x: 462, y: 393, wilayah: 'Bali, NTB & NTT' },
  { id: '52', name: 'Nusa Tenggara Barat', capital: 'Mataram', lon: 116.11, lat: -8.58, x: 480, y: 391, wilayah: 'Bali, NTB & NTT' },
  { id: '53', name: 'Nusa Tenggara Timur', capital: 'Kupang', lon: 123.60, lat: -10.17, x: 631, y: 405, wilayah: 'Bali, NTB & NTT' },
  { id: '61', name: 'Kalimantan Barat', capital: 'Pontianak', lon: 109.34, lat: -0.02, x: 342, y: 206, wilayah: 'Kalimantan & Papua' },
  { id: '62', name: 'Kalimantan Tengah', capital: 'Palangkaraya', lon: 113.92, lat: -2.21, x: 435, y: 255, wilayah: 'Kalimantan & Papua' },
  { id: '63', name: 'Kalimantan Selatan', capital: 'Banjarmasin', lon: 114.59, lat: -3.32, x: 449, y: 279, wilayah: 'Kalimantan & Papua' },
  { id: '64', name: 'Kalimantan Timur', capital: 'Samarinda', lon: 117.15, lat: -0.50, x: 501, y: 218, wilayah: 'Kalimantan & Papua' },
  { id: '65', name: 'Kalimantan Utara', capital: 'Tanjung Selor', lon: 117.36, lat: 2.84, x: 505, y: 140, wilayah: 'Kalimantan & Papua' },
  { id: '71', name: 'Sulawesi Utara', capital: 'Manado', lon: 124.84, lat: 1.48, x: 655, y: 172, wilayah: 'Sulawesi & Maluku' },
  { id: '72', name: 'Sulawesi Tengah', capital: 'Palu', lon: 119.87, lat: -0.90, x: 555, y: 226, wilayah: 'Sulawesi & Maluku' },
  { id: '73', name: 'Sulawesi Selatan', capital: 'Makassar', lon: 119.42, lat: -5.14, x: 546, y: 320, wilayah: 'Sulawesi & Maluku' },
  { id: '74', name: 'Sulawesi Tenggara', capital: 'Kendari', lon: 122.51, lat: -3.97, x: 610, y: 295, wilayah: 'Sulawesi & Maluku' },
  { id: '75', name: 'Gorontalo', capital: 'Gorontalo', lon: 123.06, lat: 0.54, x: 620, y: 194, wilayah: 'Sulawesi & Maluku' },
  { id: '76', name: 'Sulawesi Barat', capital: 'Mamuju', lon: 118.88, lat: -2.67, x: 535, y: 265, wilayah: 'Sulawesi & Maluku' },
  { id: '81', name: 'Maluku', capital: 'Ambon', lon: 128.18, lat: -3.70, x: 724, y: 288, wilayah: 'Sulawesi & Maluku' },
  { id: '82', name: 'Maluku Utara', capital: 'Sofifi', lon: 127.56, lat: 0.73, x: 712, y: 189, wilayah: 'Sulawesi & Maluku' },
  { id: '92', name: 'Papua Barat', capital: 'Manokwari', lon: 134.06, lat: -0.86, x: 843, y: 225, wilayah: 'Kalimantan & Papua' },
  { id: '91', name: 'Papua', capital: 'Jayapura', lon: 140.71, lat: -2.53, x: 920, y: 263, wilayah: 'Kalimantan & Papua' }
];
