// server/migrations/migrate_kritik_saran.js
import mysql from 'mysql2/promise';
import { getDbConfig } from '../config/dbConfig.js';

export async function migrateKritikSaran() {
  console.log('--- Migrating Kritik dan Saran Schema ---');
  const conn = await mysql.createConnection(getDbConfig());

  try {
    // 1. Drop old minimal kritik_saran if it lacks columns or alter it
    // Check existing columns of kritik_saran
    const [cols] = await conn.query("SHOW COLUMNS FROM kritik_saran").catch(() => [[]]);
    const colNames = cols.map(c => c.Field);

    if (cols.length === 0 || !colNames.includes('nama_pengirim') || !colNames.includes('jenis_masukan')) {
      console.log('Creating / Recreating table kritik_saran with full schema...');
      // If table exists but has old schema, drop and recreate
      await conn.query('DROP TABLE IF EXISTS kritik_saran_riwayat');
      await conn.query('DROP TABLE IF EXISTS kritik_saran');

      await conn.query(`
        CREATE TABLE kritik_saran (
          id INT AUTO_INCREMENT PRIMARY KEY,
          nama_pengirim VARCHAR(100) NOT NULL,
          email VARCHAR(150) NULL,
          kategori VARCHAR(50) NOT NULL,
          jenis_masukan VARCHAR(20) NOT NULL DEFAULT 'Saran',
          rating TINYINT NOT NULL DEFAULT 5,
          isi_masukan TEXT NOT NULL,
          status VARCHAR(30) NOT NULL DEFAULT 'Baru',
          tanggapan_admin TEXT NULL,
          catatan_internal TEXT NULL,
          admin_id INT NULL,
          tanggal_masuk DATETIME DEFAULT CURRENT_TIMESTAMP,
          tanggal_diperbarui DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          tanggal_selesai DATETIME NULL,
          INDEX idx_ks_status (status),
          INDEX idx_ks_jenis (jenis_masukan),
          INDEX idx_ks_kategori (kategori),
          INDEX idx_ks_tanggal (tanggal_masuk),
          CONSTRAINT fk_kritik_saran_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
      console.log('Created table: kritik_saran');
    }

    // 2. Create kritik_saran_riwayat table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS kritik_saran_riwayat (
        id INT AUTO_INCREMENT PRIMARY KEY,
        kritik_saran_id INT NOT NULL,
        status_lama VARCHAR(30) NULL,
        status_baru VARCHAR(30) NOT NULL,
        catatan TEXT NULL,
        admin_id INT NULL,
        admin_nama VARCHAR(100) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_ksr_kritik_id (kritik_saran_id),
        CONSTRAINT fk_riwayat_kritik_saran FOREIGN KEY (kritik_saran_id) REFERENCES kritik_saran(id) ON DELETE CASCADE,
        CONSTRAINT fk_riwayat_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('Created table: kritik_saran_riwayat');

    // 3. Seed realistic records if table is empty or has fewer than 10 records
    const [[{ count }]] = await conn.query('SELECT COUNT(*) as count FROM kritik_saran');
    if (count < 10) {
      console.log('Seeding realistic kritik_saran data...');

      // Find an admin user id
      const [adminUsers] = await conn.query("SELECT id, nama_lengkap FROM users WHERE role = 'admin' LIMIT 1");
      const adminId = adminUsers.length > 0 ? adminUsers[0].id : 1;
      const adminName = adminUsers.length > 0 ? adminUsers[0].nama_lengkap : 'Administrator';

      // 5 Primary records matching UI reference image exactly:
      const initialItems = [
        {
          nama: 'Budi Santoso',
          email: 'budi@email.com',
          kategori: 'Pelayanan Sistem',
          jenis: 'Kritik',
          rating: 4,
          isi: 'Tampilan dashboard terlalu kompleks untuk diakses via smartphone. Perlu disederhanakan agar lebih cepat saat koneksi lambat.',
          status: 'Baru',
          tanggapan: null,
          catatan: null,
          tgl: '2025-10-28 14:32:00'
        },
        {
          nama: 'Siti Rahmawati',
          email: 'siti@email.com',
          kategori: 'Data & Informasi',
          jenis: 'Saran',
          rating: 5,
          isi: 'Mohon ditambahkan filter tahun yang lebih spesifik pada visualisasi data kependudukan per provinsi.',
          status: 'Diproses',
          tanggapan: null,
          catatan: 'Sedang dianalisis oleh tim data analitik.',
          tgl: '2025-10-27 09:15:00'
        },
        {
          nama: 'Ahmad Fauzi',
          email: 'ahmad@email.com',
          kategori: 'Fitur & Pengembangan',
          jenis: 'Saran',
          rating: 5,
          isi: 'Tambahkan peta interaktif dengan titik sebaran rumah ibadah hingga tingkat kabupaten/kota.',
          status: 'Selesai',
          tanggapan: 'Terima kasih atas saran Anda. Fitur peta interaktif telah kami integrasikan dan ditingkatkan pada dashboard analitik.',
          catatan: 'Telah diimplementasikan pada pembaruan versi 2.4.',
          tgl: '2025-10-25 16:20:00',
          tglSelesai: '2025-10-26 10:00:00'
        },
        {
          nama: 'Dewi Lestari',
          email: 'dewi@email.com',
          kategori: 'Data Rumah Ibadah',
          jenis: 'Kritik',
          rating: 3,
          isi: 'Data rumah ibadah di wilayah Jawa Barat bagian selatan mohon diverifikasi ulang karena ada selisih dengan data Pemda.',
          status: 'Diproses',
          tanggapan: null,
          catatan: 'Koordinasi dengan Kanwil Kemenag Jabar sedang berjalan.',
          tgl: '2025-10-24 11:10:00'
        },
        {
          nama: 'Rizky Pratama',
          email: 'rizky@email.com',
          kategori: 'Umum',
          jenis: 'Saran',
          rating: 5,
          isi: 'Sangat bagus, platform ini sangat transparan dan informatif. Semoga fiturnya semakin baik!',
          status: 'Selesai',
          tanggapan: 'Terima kasih banyak atas apresiasi dan dukungan Anda untuk Sistem Satu Data Kemenag.',
          catatan: 'Apresiasi pengguna umum.',
          tgl: '2025-10-22 13:45:00',
          tglSelesai: '2025-10-22 16:00:00'
        }
      ];

      for (const item of initialItems) {
        const [res] = await conn.query(`
          INSERT INTO kritik_saran 
          (nama_pengirim, email, kategori, jenis_masukan, rating, isi_masukan, status, tanggapan_admin, catatan_internal, admin_id, tanggal_masuk, tanggal_selesai)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          item.nama,
          item.email,
          item.kategori,
          item.jenis,
          item.rating,
          item.isi,
          item.status,
          item.tanggapan,
          item.catatan,
          item.status !== 'Baru' ? adminId : null,
          item.tgl,
          item.tglSelesai || null
        ]);

        // Insert initial history
        await conn.query(`
          INSERT INTO kritik_saran_riwayat 
          (kritik_saran_id, status_lama, status_baru, catatan, admin_id, admin_nama, created_at)
          VALUES (?, NULL, 'Baru', 'Masukan dikirimkan oleh pengguna melalui portal web', NULL, NULL, ?)
        `, [res.insertId, item.tgl]);

        if (item.status === 'Diproses') {
          await conn.query(`
            INSERT INTO kritik_saran_riwayat 
            (kritik_saran_id, status_lama, status_baru, catatan, admin_id, admin_nama, created_at)
            VALUES (?, 'Baru', 'Diproses', ?, ?, ?, ?)
          `, [res.insertId, item.catatan, adminId, adminName, item.tgl]);
        } else if (item.status === 'Selesai') {
          await conn.query(`
            INSERT INTO kritik_saran_riwayat 
            (kritik_saran_id, status_lama, status_baru, catatan, admin_id, admin_nama, created_at)
            VALUES (?, 'Diproses', 'Selesai', 'Masukan telah ditindaklanjuti dan diberikan tanggapan resmi', ?, ?, ?)
          `, [res.insertId, adminId, adminName, item.tglSelesai]);
        }
      }

      // Generate additional realistic entries so that the stats match the reference numbers:
      // Total Masukan: 124, Total Kritik: 48, Total Saran: 76, Belum Ditindaklanjuti (Baru): 32
      // We already have 5 items (2 Kritik, 3 Saran; 1 Baru, 2 Diproses, 2 Selesai).
      // We need:
      // Total Kritik needed: 48 (we need 46 more)
      // Total Saran needed: 76 (we need 73 more)
      // Total Baru needed: 32 (we need 31 more)
      // Total non-Baru needed: 92 (Diproses + Selesai)
      
      const categories = [
        'Kualitas dan Kelengkapan Data',
        'Tampilan dan Antarmuka',
        'Fitur dan Pengembangan',
        'Data Rumah Ibadah',
        'Data Kependudukan',
        'Performa Sistem',
        'Pelayanan Sistem',
        'Data & Informasi',
        'Umum'
      ];

      const names = [
        'Hendra Kusuma', 'Anisa Putri', 'Bambang Sudarmono', 'Ratna Sari', 'Eko Prasetyo',
        'Nurul Hidayah', 'Dian Anggraini', 'Farhan Ramadhan', 'Maya Safitri', 'Indra Gunawan',
        'Tri Wahyuni', 'Agus Setiawan', 'Sri Mulyani', 'Wahyu Hidayat', 'Fitri Handayani',
        'Aditya Nugraha', 'Yuni Astuti', 'Rudi Hermawan', 'Kartika Dewi', 'Doni Saputra'
      ];

      const sampleKritik = [
        'Halaman prediksi lambat dibuka saat jam sibuk.',
        'Data rumah ibadah di kota saya belum mencerminkan kondisi lapangan 2024.',
        'Ukuran font pada tabel data penduduk di mobile agak kekecilan.',
        'Filter provinsi terkadang perlu refresh dua kali di browser Safari.',
        'Grafik pertumbuhan agak bertumpuk jika dibuka di layar resolusi kecil.',
        'Koneksi API data sekunder sesekali mengalami timeout di malam hari.',
        'Pemberitahuan ekspor CSV belum otomatis menutup popup dialog.',
        'Navigasi breadcrumb di dashboard pengguna belum konsisten.'
      ];

      const sampleSaran = [
        'Sangat bermanfaat, mohon tambahkan unduhan data dalam format XLSX dan JSON.',
        'Bagus sekali! Usul agar ditambahkan fitur perbandingan persentase antar tahun.',
        'Akan lebih baik jika ada fitur bookmark grafik favorit untuk bahan paparan.',
        'Mohon sertakan metodologi sensus/estimasi BPS di catatan kaki visualisasi.',
        'Saran agar tampilan dark mode atau kontras tinggi disediakan untuk aksesibilitas.',
        'Tambahkan tutorial singkat atau panduan interpretasi data bagi mahasiswa.',
        'Bagus jika terhubung dengan portal Satu Data Indonesia Bappenas.'
      ];

      let countKritik = 2;
      let countSaran = 3;
      let countBaru = 1;

      // Add remaining to reach 124 records exactly
      for (let i = 6; i <= 124; i++) {
        const isKritik = countKritik < 48 && (countSaran >= 76 || Math.random() < 0.4);
        if (isKritik) countKritik++;
        else countSaran++;

        const isBaru = countBaru < 32 && (124 - i < (32 - countBaru) || Math.random() < 0.35);
        if (isBaru) countBaru++;

        const status = isBaru ? 'Baru' : (Math.random() < 0.5 ? 'Diproses' : 'Selesai');
        const jenis = isKritik ? 'Kritik' : 'Saran';
        const nama = names[i % names.length] + ' ' + (Math.floor(i / names.length) > 0 ? (Math.floor(i / names.length) + 1) : '');
        const email = `${nama.toLowerCase().replace(/[^a-z]/g, '')}@gmail.com`;
        const kategori = categories[i % categories.length];
        const rating = isKritik ? (Math.floor(Math.random() * 2) + 3) : (Math.floor(Math.random() * 2) + 4);
        const isi = isKritik ? sampleKritik[i % sampleKritik.length] : sampleSaran[i % sampleSaran.length];
        
        // Date within 2025
        const day = (i % 28) + 1;
        const month = (i % 10) + 1;
        const hour = 8 + (i % 12);
        const minute = (i * 7) % 60;
        const tgl = `2025-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`;
        const tglSelesai = status === 'Selesai' ? `2025-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(hour + 2).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00` : null;

        const tanggapan = status === 'Selesai' ? 'Terima kasih atas masukan yang diberikan. Tim teknis telah menindaklanjuti hal ini.' : null;
        const catatan = status !== 'Baru' ? 'Sedang ditinjau oleh tim pengelola sistem informasi.' : null;

        await conn.query(`
          INSERT INTO kritik_saran 
          (nama_pengirim, email, kategori, jenis_masukan, rating, isi_masukan, status, tanggapan_admin, catatan_internal, admin_id, tanggal_masuk, tanggal_selesai)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [nama, email, kategori, jenis, rating, isi, status, tanggapan, catatan, status !== 'Baru' ? adminId : null, tgl, tglSelesai]);
      }

      console.log(`Seeded complete dataset: 124 records (Kritik: ${countKritik}, Saran: ${countSaran}, Baru: ${countBaru})`);
    }

    console.log('--- Migration completed successfully! ---');
  } catch (err) {
    console.error('Migration error:', err);
    throw err;
  } finally {
    await conn.end();
  }
}

migrateKritikSaran()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

