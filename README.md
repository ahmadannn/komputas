# Stock AI Management — Tugas 11 (No. 2)

Implementasi kode **Front-end (Static Web)** dan **Back-end (HTTP REST API)** untuk aplikasi **Stock AI Management** sebagai kelanjutan rancangan arsitektur dan wireframe pada Tugas 10 (CAK3EAB3 Komputasi Awan dan Terdistribusi).

Komunikasi antara front-end dan back-end menggunakan **protokol HTTP** (`HTTP/1.1` dengan metode `GET`, `POST`, `PUT`, `DELETE`, `OPTIONS`, header `Content-Type: application/json`, dan `Authorization: Bearer <token>`).

## Struktur Proyek

```text
├── frontend/                 # Static Front-end (HTML, CSS, JavaScript)
│   ├── index.html            # 7 layar utama (Login, Register, Dashboard, Produk, Supplier, Transaksi, Restock AI)
│   ├── css/styles.css
│   ├── js/
│   │   ├── api.js            # HTTP client (fetch ke back-end API)
│   │   └── app.js            # Logika UI & state aplikasi
│   ├── server.js             # Static HTTP server ringan (port 8080)
│   └── nginx.conf            # Contoh konfigurasi Nginx untuk deployment VM/EC2
└── backend/                  # Back-end Application (Node.js HTTP REST API)
    ├── package.json
    ├── src/
    │   ├── config.js
    │   ├── app.js
    │   ├── server.js         # Entry point server HTTP (port 3000)
    │   ├── db/store.js       # Penyimpanan JSON + data awal (seed)
    │   ├── services/restockService.js  # Logika rekomendasi restock berbasis aturan
    │   ├── routes/api.js     # Endpoint REST API HTTP
    │   └── utils/
    │       ├── auth.js       # Hashing password (scrypt) & token HMAC-SHA256
    │       └── http.js       # Parser JSON, CORS headers, & response helper
    └── tests/api.test.js     # Pengujian integrasi HTTP API
```

## Cara Menjalankan Secara Lokal

Prasyarat: **Node.js** (v18 atau lebih baru). Tidak memerlukan instalasi paket eksternal (`zero dependencies`).

### 1. Jalankan Back-end HTTP Server (Port `3000`)

```bash
cd backend
npm start
```

Server API berjalan di `http://localhost:3000`.

### 2. Jalankan Static Front-end Server (Port `8080`)

Buka terminal baru:

```bash
node frontend/server.js
```

Lalu buka browser dan akses `http://localhost:8080`.

> **Akun Demo (Sesuai Wireframe Tugas 10):**
> - Admin Gudang: `admin@stockai.demo` / `admin123`
> - Pemilik Toko: `owner@stockai.demo` / `owner123`
> - Atau buat akun baru melalui halaman **Register**.

## Daftar Endpoint HTTP Back-end

| Metode | Endpoint | Fungsi |
|---|---|---|
| `GET` | `/api/health` | Cek status server HTTP |
| `POST` | `/api/auth/register` | Registrasi pengguna baru |
| `POST` | `/api/auth/login` | Autentikasi & menghasilkan Bearer token |
| `GET` | `/api/auth/me` | Profil pengguna yang sedang login |
| `GET` | `/api/dashboard` | Ringkasan KPI & produk perlu perhatian |
| `GET/POST` | `/api/products` | Daftar/pencarian produk & tambah produk |
| `PUT/DELETE` | `/api/products/:id` | Ubah & hapus produk |
| `GET/POST` | `/api/suppliers` | Daftar/pencarian supplier & tambah supplier |
| `PUT/DELETE` | `/api/suppliers/:id` | Ubah & hapus supplier |
| `GET/POST` | `/api/transactions` | Riwayat transaksi & catat transaksi `IN`/`OUT` |
| `PUT/DELETE` | `/api/transactions/:id` | Ubah & hapus transaksi (stok otomatis disesuaikan) |
| `GET` | `/api/restock-recommendations` | Perhitungan saran restock AI berbasis aturan |

## Pengujian Otomatis (HTTP Integration Test)

```bash
cd backend
npm test
```

## Panduan Upload ke GitHub

```bash
git init
git add .
git commit -m "Implementasi front-end dan back-end HTTP Stock AI Management (Tugas 11 No. 2)"
git branch -M main
git remote add origin https://github.com/<username>/<nama-repo>.git
git push -u origin main
```
