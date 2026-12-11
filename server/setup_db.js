// server/setup_db.js
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { getDbConfig } from './config/dbConfig.js';

export async function runMigration() {
  console.log('--- Running Database Migration & Setup ---');
  const conn = await mysql.createConnection(getDbConfig());

  try {
    // 1. Table users (pengguna)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        nama_lengkap VARCHAR(100) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'admin',
        email VARCHAR(150) NULL,
        instansi VARCHAR(150) NULL,
        pref_bahasa VARCHAR(5) NOT NULL DEFAULT 'id',
        pref_tema VARCHAR(10) NOT NULL DEFAULT 'terang',
        pref_per_halaman INT NOT NULL DEFAULT 10,
        failed_attempts INT NOT NULL DEFAULT 0,
        locked_until DATETIME NULL,
        recovery_code_hash VARCHAR(255) NULL,
        recovery_failed_attempts INT NOT NULL DEFAULT 0,
        recovery_locked_until DATETIME NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Checked table: users');

    // 2. Table activity_logs (log aktivitas)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS activity_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        username VARCHAR(50) NOT NULL,
        action VARCHAR(50) NOT NULL,
        entity VARCHAR(50) NOT NULL,
        entity_id VARCHAR(100) NULL,
        deskripsi TEXT NOT NULL,
        nilai_sebelum JSON NULL,
        nilai_sesudah JSON NULL,
        ip_address VARCHAR(50) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_action (action),
        INDEX idx_entity (entity),
        INDEX idx_created (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Checked table: activity_logs');

    // 3. Table master_agama
    await conn.query(`
      CREATE TABLE IF NOT EXISTS master_agama (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nama VARCHAR(50) NOT NULL UNIQUE,
        slug VARCHAR(50) NOT NULL UNIQUE,
        keterangan VARCHAR(255) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 4. Table master_jenis_rumah_ibadah
    await conn.query(`
      CREATE TABLE IF NOT EXISTS master_jenis_rumah_ibadah (
        id INT AUTO_INCREMENT PRIMARY KEY,
        agama VARCHAR(50) NOT NULL,
        jenis VARCHAR(100) NOT NULL,
        keterangan VARCHAR(255) NULL,
        UNIQUE KEY uq_agama_jenis (agama, jenis)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 5. Table master_periode
    await conn.query(`
      CREATE TABLE IF NOT EXISTS master_periode (
        id INT AUTO_INCREMENT PRIMARY KEY,
        tahun SMALLINT NOT NULL UNIQUE,
        status VARCHAR(20) DEFAULT 'aktif',
        keterangan VARCHAR(255) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 6. Table master_sumber_data
    await conn.query(`
      CREATE TABLE IF NOT EXISTS master_sumber_data (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nama VARCHAR(150) NOT NULL,
        institusi VARCHAR(100) DEFAULT 'Kementerian Agama RI',
        tahun_rilis SMALLINT NULL,
        url_dokumen VARCHAR(255) NULL,
        keterangan TEXT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 6b. Table provinsi
    await conn.query(`
      CREATE TABLE IF NOT EXISTS provinsi (
        kode_wilayah VARCHAR(2) NOT NULL PRIMARY KEY,
        nama VARCHAR(100) NOT NULL,
        gugus_wilayah VARCHAR(50) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Checked table: provinsi');

    // 6c. Table penduduk (FK ke master_agama, master_periode, provinsi)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS penduduk (
        id INT AUTO_INCREMENT PRIMARY KEY,
        tahun SMALLINT NOT NULL,
        kode_wilayah VARCHAR(2) NOT NULL,
        agama VARCHAR(50) NOT NULL,
        jumlah INT NOT NULL,
        UNIQUE KEY uq_penduduk (tahun, kode_wilayah, agama),
        KEY idx_filter (tahun, agama, kode_wilayah),
        CONSTRAINT fk_penduduk_agama FOREIGN KEY (agama) REFERENCES master_agama(nama) ON UPDATE CASCADE,
        CONSTRAINT fk_penduduk_periode FOREIGN KEY (tahun) REFERENCES master_periode(tahun) ON UPDATE CASCADE,
        CONSTRAINT fk_penduduk_provinsi FOREIGN KEY (kode_wilayah) REFERENCES provinsi(kode_wilayah) ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Checked table: penduduk');

    // 6d. Table rumah_ibadah (FK ke master_agama, master_periode, provinsi)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS rumah_ibadah (
        id INT AUTO_INCREMENT PRIMARY KEY,
        tahun SMALLINT NOT NULL,
        kode_wilayah VARCHAR(2) NOT NULL,
        agama VARCHAR(50) NOT NULL,
        jenis VARCHAR(80) NOT NULL,
        jumlah INT NOT NULL,
        UNIQUE KEY uq_rumah_ibadah (tahun, kode_wilayah, agama, jenis),
        KEY idx_filter (tahun, agama, kode_wilayah),
        CONSTRAINT fk_rumah_agama FOREIGN KEY (agama) REFERENCES master_agama(nama) ON UPDATE CASCADE,
        CONSTRAINT fk_rumah_periode FOREIGN KEY (tahun) REFERENCES master_periode(tahun) ON UPDATE CASCADE,
        CONSTRAINT fk_rumah_provinsi FOREIGN KEY (kode_wilayah) REFERENCES provinsi(kode_wilayah) ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Checked table: rumah_ibadah');

    // 7. Table kritik_saran (Feedback Pengguna)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS kritik_saran (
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

    // 8. Table kritik_saran_riwayat (Riwayat Penanganan)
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

    // Ensure Unique Indexes on penduduk & rumah_ibadah to reject duplicates
    const [pendIdx] = await conn.query("SHOW INDEX FROM penduduk WHERE Key_name = 'uq_penduduk'");
    if (pendIdx.length === 0) {
      console.log('Adding UNIQUE constraint uq_penduduk (tahun, kode_wilayah, agama)...');
      await conn.query(`
        ALTER TABLE penduduk 
        ADD UNIQUE KEY uq_penduduk (tahun, kode_wilayah, agama)
      `);
    }

    const [rumahIdx] = await conn.query("SHOW INDEX FROM rumah_ibadah WHERE Key_name = 'uq_rumah_ibadah'");
    if (rumahIdx.length === 0) {
      console.log('Adding UNIQUE constraint uq_rumah_ibadah (tahun, kode_wilayah, agama, jenis)...');
      await conn.query(`
        ALTER TABLE rumah_ibadah 
        ADD UNIQUE KEY uq_rumah_ibadah (tahun, kode_wilayah, agama, jenis)
      `);
    }

    const isProd = process.env.NODE_ENV === 'production';

    // Seed default admin user if not exists
    const adminUsername = (process.env.SEED_ADMIN_USERNAME || 'admin').trim();
    const adminSeedPassword = process.env.SEED_ADMIN_PASSWORD || (isProd ? '' : 'admin123');
    const [existingUsers] = await conn.query('SELECT * FROM users WHERE username = ?', [adminUsername]);
    if (existingUsers.length === 0) {
      if (!adminSeedPassword) {
        console.warn('[SECURITY] SEED_ADMIN_PASSWORD belum diatur di production — akun admin default tidak dibuat otomatis.');
      } else {
        const defaultPasswordHash = await bcrypt.hash(adminSeedPassword, 10);
        await conn.query(`
          INSERT INTO users (username, password, nama_lengkap, role)
          VALUES (?, ?, ?, ?)
        `, [adminUsername, defaultPasswordHash, 'Administrator Kemenag', 'admin']);
        console.log(`Seeded admin user: "${adminUsername}"`);
      }
    }

    // Seed default pimpinan user if not exists
    const pimpinanUsername = (process.env.SEED_PIMPINAN_USERNAME || 'pimpinan').trim();
    const pimpinanSeedPassword = process.env.SEED_PIMPINAN_PASSWORD || (isProd ? '' : 'pimpinan123');
    const [existingPimpinan] = await conn.query('SELECT * FROM users WHERE username = ?', [pimpinanUsername]);
    if (existingPimpinan.length === 0) {
      if (!pimpinanSeedPassword) {
        console.warn('[SECURITY] SEED_PIMPINAN_PASSWORD belum diatur di production — akun pimpinan default tidak dibuat otomatis.');
      } else {
        const pimpinanPasswordHash = await bcrypt.hash(pimpinanSeedPassword, 10);
        await conn.query(`
          INSERT INTO users (username, password, nama_lengkap, role)
          VALUES (?, ?, ?, ?)
        `, [pimpinanUsername, pimpinanPasswordHash, 'Pimpinan Analis Kemenag RI', 'pimpinan']);
        console.log(`Seeded pimpinan user: "${pimpinanUsername}"`);
      }
    }

    // Seed master_agama from distinct agama if empty
    const [[countAgama]] = await conn.query('SELECT COUNT(*) as count FROM master_agama');
    if (countAgama.count === 0) {
      const agamaList = [
        ['Islam', 'islam', 'Agama Islam di Indonesia'],
        ['Kristen', 'kristen', 'Agama Kristen Protestan di Indonesia'],
        ['Kristen Katolik', 'katolik', 'Agama Kristen Katolik di Indonesia'],
        ['Hindu', 'hindu', 'Agama Hindu di Indonesia'],
        ['Buddha', 'buddha', 'Agama Buddha di Indonesia'],
        ['Konghucu', 'konghucu', 'Agama Konghucu di Indonesia'],
        ['Lainnya', 'lainnya', 'Penghayat Kepercayaan / Lainnya']
      ];
      await conn.query(`
        INSERT INTO master_agama (nama, slug, keterangan) VALUES ?
      `, [agamaList]);
      console.log('Seeded master_agama');
    }

    // Seed master_jenis_rumah_ibadah from existing rumah_ibadah if empty
    const [[countJenis]] = await conn.query('SELECT COUNT(*) as count FROM master_jenis_rumah_ibadah');
    if (countJenis.count === 0) {
      const [distinctJenis] = await conn.query('SELECT DISTINCT agama, jenis FROM rumah_ibadah ORDER BY agama, jenis');
      if (distinctJenis.length > 0) {
        const rows = distinctJenis.map(r => [r.agama, r.jenis, 'Standar Klasifikasi Kemenag']);
        await conn.query(`
          INSERT IGNORE INTO master_jenis_rumah_ibadah (agama, jenis, keterangan) VALUES ?
        `, [rows]);
        console.log(`Seeded ${distinctJenis.length} master_jenis_rumah_ibadah`);
      }
    }

    // Seed master_periode if empty or ensure years 2021-2030 exist
    const defaultPeriods = [2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030];
    const defaultPeriodRows = defaultPeriods.map(y => [y, 'aktif', `Data statistik tahun ${y}`]);
    await conn.query('INSERT IGNORE INTO master_periode (tahun, status, keterangan) VALUES ?', [defaultPeriodRows]);

    // Seed master_sumber_data if empty
    const [[countSumber]] = await conn.query('SELECT COUNT(*) as count FROM master_sumber_data');
    if (countSumber.count === 0) {
      await conn.query(`
        INSERT INTO master_sumber_data (nama, institusi, tahun_rilis, url_dokumen, keterangan)
        VALUES 
        ('Buku Statistik PPID Kemenag 2021-2025', 'Kementerian Agama RI', 2025, 'https://kemenag.go.id', 'Data resmi statistik rumah ibadah dan penduduk beragama 34 provinsi'),
        ('BPS / Ditjen Dukcapil Kemendagri', 'Ditjen Dukcapil Kemendagri', 2024, 'https://dukcapil.kemendagri.go.id', 'Data agregat pemeluk agama berbasis wilayah semesteran')
      `);
      console.log('Seeded master_sumber_data');
    }

    console.log('--- Migration & Setup Completed Successfully! ---');
  } catch (err) {
    console.error('Migration error:', err);
    throw err;
  } finally {
    await conn.end();
  }
}

// Allow direct CLI execution
if (process.argv[1] && process.argv[1].endsWith('setup_db.js')) {
  runMigration().then(() => process.exit(0)).catch(() => process.exit(1));
}
