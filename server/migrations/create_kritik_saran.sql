-- Migration: create_kritik_saran.sql
-- Sistem Informasi Analitik Data Kependudukan & Rumah Ibadah di Indonesia
-- Modul: Kritik dan Saran (Frontend & Backend Panel Admin)

-- 1. Tabel Utama: kritik_saran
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

-- 2. Tabel Riwayat Perubahan Status & Tindak Lanjut: kritik_saran_riwayat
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

