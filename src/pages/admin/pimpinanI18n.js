// src/pages/admin/pimpinanI18n.js
// Kamus bahasa sederhana untuk menu sidebar Pimpinan & halaman Pengaturan Akun.
// (Bahasa tersimpan di kolom users.pref_bahasa pada MySQL.)

const DICT = {
  id: {
    navGroupMain: 'MENU UTAMA',
    navDashboard: 'Dashboard',
    navLaporan: 'Laporan Statistik',
    navVisualisasi: 'Visualisasi Data',
    navAnalisis: 'Analisis & Prediksi',
    navLog: 'Log Aktivitas',
    navPengaturan: 'Pengaturan Akun',
    navLogout: 'Logout',

    pageTitle: 'Pengaturan Akun',
    pageSubtitle: 'Kelola informasi akun dan preferensi Anda',

    profilTitle: 'Profil Akun',
    roleLabel: 'Pimpinan',
    roleAdmin: 'Administrator',
    notFilled: 'Belum diisi',
    lastLogin: 'Login terakhir',
    editProfile: 'Ubah Profil',
    saveProfile: 'Simpan Profil',
    cancel: 'Batal',
    fieldName: 'Nama Lengkap',
    fieldEmail: 'Email',
    fieldInstansi: 'Instansi',
    phName: 'Masukkan nama lengkap',
    phEmail: 'contoh@kemenag.go.id',
    phInstansi: 'Contoh: Kementerian Agama RI',

    pwTitle: 'Ubah Kata Sandi',
    pwOld: 'Kata Sandi Lama',
    pwNew: 'Kata Sandi Baru',
    pwConfirm: 'Konfirmasi Kata Sandi',
    phPwOld: 'Masukkan kata sandi lama',
    phPwNew: 'Masukkan kata sandi baru',
    phPwConfirm: 'Konfirmasi kata sandi baru',
    pwSave: 'Simpan Perubahan',
    pwSaving: 'Menyimpan...',
    pwHint: 'Minimal 8 karakter (kombinasi huruf & angka) dan berbeda dari kata sandi lama.',

    prefTitle: 'Preferensi Akun',
    prefLanguage: 'Bahasa',
    prefTheme: 'Tema Tampilan',
    prefPerPage: 'Jumlah Data per Halaman',
    langId: 'Bahasa Indonesia',
    langEn: 'English',
    themeLight: 'Terang',
    themeDark: 'Gelap',
    dataUnit: 'Data',
    prefSave: 'Simpan Preferensi',
    prefNote: 'Pengaturan ini akan diterapkan di seluruh halaman sistem.',
    loading: 'Memuat data akun...'
  },
  en: {
    navGroupMain: 'MAIN MENU',
    navDashboard: 'Dashboard',
    navLaporan: 'Statistical Report',
    navVisualisasi: 'Data Visualization',
    navAnalisis: 'Analysis & Forecast',
    navLog: 'Activity Log',
    navPengaturan: 'Account Settings',
    navLogout: 'Logout',

    pageTitle: 'Account Settings',
    pageSubtitle: 'Manage your account information and preferences',

    profilTitle: 'Account Profile',
    roleLabel: 'Executive',
    roleAdmin: 'Administrator',
    notFilled: 'Not provided',
    lastLogin: 'Last login',
    editProfile: 'Edit Profile',
    saveProfile: 'Save Profile',
    cancel: 'Cancel',
    fieldName: 'Full Name',
    fieldEmail: 'Email',
    fieldInstansi: 'Institution',
    phName: 'Enter full name',
    phEmail: 'example@kemenag.go.id',
    phInstansi: 'e.g. Ministry of Religious Affairs',

    pwTitle: 'Change Password',
    pwOld: 'Current Password',
    pwNew: 'New Password',
    pwConfirm: 'Confirm Password',
    phPwOld: 'Enter current password',
    phPwNew: 'Enter new password',
    phPwConfirm: 'Confirm new password',
    pwSave: 'Save Changes',
    pwSaving: 'Saving...',
    pwHint: 'At least 8 characters (letters & numbers) and different from the old password.',

    prefTitle: 'Account Preferences',
    prefLanguage: 'Language',
    prefTheme: 'Display Theme',
    prefPerPage: 'Rows per Page',
    langId: 'Bahasa Indonesia',
    langEn: 'English',
    themeLight: 'Light',
    themeDark: 'Dark',
    dataUnit: 'Rows',
    prefSave: 'Save Preferences',
    prefNote: 'These settings are applied across the whole system.',
    loading: 'Loading account data...'
  }
};

export function createTranslator(lang = 'id') {
  const table = DICT[lang] || DICT.id;
  return (key) => table[key] ?? DICT.id[key] ?? key;
}

export const PER_PAGE_OPTIONS = [5, 10, 20, 50];
