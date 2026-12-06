import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import { getDbConfig } from './config/dbConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_CONFIG = getDbConfig();

function getGugusWilayah(kode) {
  const k = Number(kode);
  if (k >= 31 && k <= 36) return 'Jawa';
  if ((k >= 11 && k <= 19) || k === 21) return 'Sumatera';
  if ((k >= 71 && k <= 76) || k === 81 || k === 82) return 'Sulawesi & Maluku';
  if (k >= 51 && k <= 53) return 'Bali, NTB & NTT';
  if ((k >= 61 && k <= 65) || k === 91 || k === 92) return 'Kalimantan & Papua';
  return null;
}

async function runImport() {
  console.log('Connecting to database:', DB_CONFIG.database);
  const connection = await mysql.createConnection(DB_CONFIG);

  try {
    // 1. Read JSON data from server/data
    const rumahIbadahPath = path.join(__dirname, 'data', 'rumahIbadah.json');
    const pendudukPath = path.join(__dirname, 'data', 'penduduk.json');

    const rumahIbadahData = JSON.parse(fs.readFileSync(rumahIbadahPath, 'utf8'));
    const pendudukData = JSON.parse(fs.readFileSync(pendudukPath, 'utf8'));

    console.log(`Loaded ${rumahIbadahData.length} records from rumahIbadah.json`);
    console.log(`Loaded ${pendudukData.length} records from penduduk.json`);

    // 2. Truncate existing tables safely
    console.log('Clearing existing tables...');
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    await connection.query('TRUNCATE TABLE rumah_ibadah');
    await connection.query('TRUNCATE TABLE penduduk');
    await connection.query('TRUNCATE TABLE provinsi');
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');

    // 3. Populate provinsi
    const provinceMap = new Map();
    rumahIbadahData.forEach((item) => {
      const code = String(item['Kode Wilayah']).trim();
      const name = String(item['Provinsi']).trim();
      if (code && name && !provinceMap.has(code)) {
        provinceMap.set(code, name);
      }
    });

    // Reverse lookup map for province name -> code
    const nameToCodeMap = new Map();
    for (const [code, name] of provinceMap.entries()) {
      nameToCodeMap.set(name.toLowerCase(), code);
    }

    const provRows = Array.from(provinceMap.entries()).map(([kode, nama]) => [
      kode,
      nama,
      getGugusWilayah(kode)
    ]);

    await connection.query(
      'INSERT INTO provinsi (kode_wilayah, nama, gugus_wilayah) VALUES ?',
      [provRows]
    );
    console.log(`Inserted ${provRows.length} provinces.`);

    // 4. Batch insert rumah_ibadah
    const BATCH_SIZE = 500;
    const rumahIbadahRows = rumahIbadahData.map((item) => [
      Number(item['Tahun']),
      String(item['Kode Wilayah']).trim(),
      String(item['Agama']).trim(),
      String(item['Jenis Rumah Ibadah']).trim(),
      Number(item['Jumlah Rumah Ibadah'] || 0)
    ]);

    for (let i = 0; i < rumahIbadahRows.length; i += BATCH_SIZE) {
      const batch = rumahIbadahRows.slice(i, i + BATCH_SIZE);
      await connection.query(
        'INSERT INTO rumah_ibadah (tahun, kode_wilayah, agama, jenis, jumlah) VALUES ?',
        [batch]
      );
    }
    console.log(`Inserted ${rumahIbadahRows.length} rumah_ibadah records.`);

    // 5. Batch insert penduduk
    const pendudukRows = pendudukData.map((item) => {
      let code = String(item.kode_wilayah || '').trim();
      if (!provinceMap.has(code)) {
        const found = nameToCodeMap.get(String(item.provinsi || '').toLowerCase().trim());
        if (found) code = found;
      }
      return [
        Number(item.tahun),
        code,
        String(item.agama).trim(),
        Number(item.jumlah_penduduk || 0)
      ];
    });

    for (let i = 0; i < pendudukRows.length; i += BATCH_SIZE) {
      const batch = pendudukRows.slice(i, i + BATCH_SIZE);
      await connection.query(
        'INSERT INTO penduduk (tahun, kode_wilayah, agama, jumlah) VALUES ?',
        [batch]
      );
    }
    console.log(`Inserted ${pendudukRows.length} penduduk records.`);

    console.log('Import completed successfully!');
  } catch (error) {
    console.error('Import failed:', error);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

runImport();
