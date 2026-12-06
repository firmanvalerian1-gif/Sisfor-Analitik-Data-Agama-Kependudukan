# React + Vite

## Sinkronisasi Dashboard

Ringkasan agregat dashboard menggunakan service backend bersama `server/services/dashboardAnalytics.js`.
Endpoint ringkasan yang mengonsumsi agregasi tersebut:

- `GET /api/public/summary?tahun=<tahun>&kode_wilayah=<kode opsional>`
- `GET /api/admin/dashboard-stats?tahun=<tahun>`
- `GET /api/admin/pimpinan/summary?tahun=<tahun>&wilayah=<kode opsional>`

Total penduduk, rumah ibadah, distribusi agama, dan rasio dihitung untuk tahun serta wilayah yang sama. Rasio agregat adalah **total penduduk dibagi total rumah ibadah**; ini bukan rasio khusus untuk masing-masing agama. Proyeksi publik menggunakan histori yang tersedia dan tidak dibuat jika kurang dari dua titik tahun historis.

Daftar tahun yang dapat dipilih berasal dari tahun yang memiliki data pada kedua dataset. Ringkasan kosong harus ditampilkan sebagai data tidak tersedia, bukan diganti dengan angka contoh. Model wilayah yang tersedia saat ini adalah nasional dan provinsi; kabupaten/kota belum didukung karena sumber tabel/relasinya belum ditemukan dalam implementasi yang diaudit.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
