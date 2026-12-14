# KasMadrasah

Sistem Informasi Keuangan **MA Nahdlatul Ulama** berbasis web, untuk memudahkan bendahara mengelola keuangan madrasah. Dapat diakses lewat laptop maupun HP.

**Buka aplikasi:** https://leafy-blini-4a3aca.netlify.app

Proyek UAS mata kuliah Aplikasi Komputer Manajemen.

## Fitur Utama

- Daftar dan login dengan email dan password
- Pencatatan pemasukan
- Pencatatan pengeluaran
- Pembayaran SPP per kelas
- Pengiriman dan verifikasi bukti pembayaran SPP
- Anggaran dan realisasi dalam diagram batang
- Laporan keuangan

## Pengguna

| Peran | Hak akses |
|---|---|
| Admin (operator) | Semua menu, termasuk mengelola akun |
| Bendahara | Mengelola pemasukan, pengeluaran, SPP, anggaran, dan laporan |
| Kepala Madrasah | Melihat beranda, anggaran, dan laporan |
| Wali Murid | Melihat tagihan SPP anak dan mengirim bukti pembayaran |

## Teknologi

- HTML, CSS, JavaScript
- Firebase Authentication (login)
- Cloud Firestore (database)
- Netlify (hosting)
- Visual Studio Code

## Struktur File

| File | Isi |
|---|---|
| `index.html` | Halaman aplikasi |
| `style.css` | Tampilan |
| `app.js` | Logika aplikasi |
| `firebase-config.js` | Sambungan ke Firebase |
| `latar.jpg` | Foto latar |

## Catatan

Nama siswa di aplikasi ini adalah data contoh, bukan data asli.
