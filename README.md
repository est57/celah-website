# celah.org

Website untuk [Celah](https://github.com/est57/celah-research-gap), aplikasi desktop untuk analisis bibliometrik dan pencarian celah penelitian.

Situs statis tanpa framework. Semua berkas ada di `public/`, dan di-host di Cloudflare Workers (static assets).

## Pratinjau lokal

```bash
npm ci
npx wrangler dev --port 5055
```

Buka http://localhost:5055. Perintah ini memakai `_headers` dan halaman 404 yang sama dengan situs live.

## Deploy

Otomatis setiap push ke `main` lewat Cloudflare Workers Builds.

| Pengaturan | Nilai |
| --- | --- |
| Build command | *(kosong)* |
| Deploy command | `npx wrangler deploy` |
| Deploy command branch selain `main` | `npx wrangler deploy --dry-run` (hanya menguji build, tidak menerbitkan) |

- Versi wrangler dikunci di `package.json` dan `package-lock.json`. Untuk memperbarui: `npm install --save-dev --save-exact wrangler@latest`, uji lokal, lalu commit kedua file.
- Alamat `workers.dev` dan preview dimatikan (`workers_dev`, `preview_urls`) supaya situs hanya bisa dibuka lewat celah.org, di belakang Cloudflare Access.
- `wrangler.jsonc`: static assets dari `public/`, halaman 404 dari `public/404.html`.
- `public/_headers`: header keamanan (CSP, HSTS, dan lainnya) serta aturan cache.
- Sebelum deploy, wrangler menjalankan `node scripts/build.mjs` (lihat di bawah).

## Build (`node scripts/build.mjs`)

Jalankan setelah mengubah teks atau tampilan, lalu commit hasilnya. Skrip ini:

1. Mengambil versi rilis terbaru dan `docs/PANDUAN.md` dari repo aplikasi di GitHub (bila offline, memakai salinan di `content/`).
2. Mengisi halaman Indonesia `public/index.html`: angka versi, FAQ, dan data terstruktur (JSON-LD).
3. Membuat halaman Inggris `public/en/index.html` dari `content/en.json`. Build gagal bila ada teks yang belum diterjemahkan.
4. Membuat halaman panduan `public/panduan/index.html` dari `content/panduan.md`.
5. Menulis `public/sitemap.xml`.
6. Menambahkan hash isi file ke alamat CSS/JS (`?v=...`) supaya browser selalu mengambil versi terbaru.
7. Saat build branch `main` di Cloudflare: melaporkan halaman yang berubah ke [IndexNow](https://www.indexnow.org/) (Bing, Yandex, dan lainnya; Google tidak memakai IndexNow). Setiap halaman punya sidik jari isi (`<meta name="celah-build">`); hanya halaman yang sidik jarinya berbeda dari versi live yang dilaporkan. Kunci IndexNow ada di `content/indexnow.json` dan file `public/<kunci>.txt`. Kunci ini memang publik, jangan dihapus. Laporan manual: `INDEXNOW=1 node scripts/build.mjs` (halaman berubah) atau `INDEXNOW=all node scripts/build.mjs` (semua halaman).

Mengubah teks:

- Teks Indonesia: langsung di `public/index.html`. Elemen yang diterjemahkan punya atribut `data-i18n="kunci"`.
- Teks Inggris: `content/en.json`, dengan kunci yang sama.
- FAQ (dua bahasa): `content/faq.json`.
- Panduan instalasi: `content/instalasi.md` (Indonesia, halaman `/instalasi/`) dan `content/install-en.md` (Inggris, halaman `/en/install/`). Mendukung judul, daftar, tabel, blok perintah (```), dan kotak catatan (baris diawali `>`).
- Jangan mengedit `public/en/`, `public/panduan/`, `public/instalasi/`, atau `public/en/install/` secara manual; semuanya ditimpa saat build.

## Isi

- `public/index.html`: halaman utama bahasa Indonesia (sumber untuk halaman Inggris)
- `public/en/`, `public/panduan/`: halaman hasil build
- `public/i18n.js`: mengarahkan pengunjung ke `/` atau `/en/` sesuai pilihan atau bahasa browser (crawler mesin pencari tidak diarahkan)
- `public/main.js`: tombol unduh sesuai sistem operasi, versi, dan tautan unduhan terbaru dari rilis GitHub
- `public/styles.css`: tampilan
- `public/assets/`: screenshot aplikasi (WebP), ikon, dan gambar pratinjau tautan `og-id.png` / `og-en.png` (1200×630)

## Forum (`/forum/`, `/en/forum/`)

Forum tanpa login. Setiap topik dan balasan masuk antrean dan baru tampil setelah disetujui moderator.

- `src/worker.js`: API forum di `/api/forum/*` dan `/api/admin/*`. Semua path lain tetap dilayani sebagai file statis.
- `migrations/`: skema database D1 `celah-forum`.
- `public/forum.js`: tampilan forum. Isi kiriman selalu ditampilkan sebagai teks biasa, tidak pernah sebagai HTML.
- `public/admin.js`: halaman moderator `/forum/admin/` (tidak diindeks mesin pencari).
- Anti-spam: Cloudflare Turnstile, honeypot, maksimal 3 tautan per kiriman, 6 kiriman per jam dan 20 per hari per pengunjung, serta pemeriksaan asal permintaan. Laporan juga memerlukan Turnstile, maksimal 10 per jam per pengunjung dan 5 laporan terbuka per kiriman. Pengunjung IPv6 dihitung per jaringan /64.
- Privasi: alamat IP tidak disimpan, hanya hash berkunci rahasia (HMAC) yang berganti setiap hari dan dihapus otomatis setelah 2 hari. Tidak ada cookie.
- Lapisan kedua halaman moderator: Cloudflare Access (aplikasi "Moderasi Forum Celah", login kode email/one-time PIN) melindungi `/forum/admin` dan `/api/admin`. Worker juga memverifikasi token Access (`Cf-Access-Jwt-Assertion`) memakai `ACCESS_TEAM_DOMAIN` dan `ACCESS_AUD` di `wrangler.jsonc`, sebelum memeriksa `ADMIN_TOKEN`. Di localhost pemeriksaan ini dimatikan lewat `.dev.vars`; di produksi, halaman moderator nonaktif bila kedua nilai itu kosong.

Pengaturan di Cloudflare (Workers & Pages › celah-website › Settings › Variables and Secrets):

| Nama | Jenis | Isi |
| --- | --- | --- |
| `TURNSTILE_SITE_KEY` | di `wrangler.jsonc` (`vars`) | Site key widget Turnstile (publik) |
| `TURNSTILE_SECRET` | Secret | Secret key widget Turnstile |
| `ADMIN_TOKEN` | Secret | Kata sandi halaman moderator, minimal 24 karakter |
| `NOTIFY_TO` | Secret | Email moderator untuk notifikasi kiriman baru (harus alamat tujuan terverifikasi di Email Routing) |
| `IP_SALT` | Secret (opsional) | Kunci acak untuk hash IP. Bila kosong, `TURNSTILE_SECRET` yang dipakai |

Notifikasi email: setiap kiriman baru memicu email ke `NOTIFY_TO` lewat Cloudflare Email Routing (pengirim `forum@celah.org`), maksimal satu email per 15 menit. Ringkasan harian dikirim pukul 07.00 WIB bila masih ada kiriman menunggu. Email hanya berisi kategori dan judul, tanpa isi kiriman. Tanpa `NOTIFY_TO` atau Email Routing, notifikasi dilewati tanpa mengganggu forum.

Tanpa `TURNSTILE_SECRET`, forum tetap bisa dibaca tetapi pengiriman dinonaktifkan. Tanpa `ADMIN_TOKEN`, halaman moderator nonaktif.

Pengembangan lokal:

```bash
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply celah-forum --local
npx wrangler dev --port 5055
```

Perubahan skema: buat file baru di `migrations/`, lalu jalankan `npx wrangler d1 migrations apply celah-forum --remote` sebelum push.

## Formulir kontak (tombol melayang)

Tombol amplop di pojok kanan bawah semua halaman publik membuka formulir: nama (opsional), email pengirim, dan pesan, dengan verifikasi Turnstile. Kodenya ada di bagian akhir `public/main.js`; API-nya `POST /api/contact` di `src/worker.js`.

- Pesan dikirim ke `NOTIFY_TO` lewat Email Routing dengan `Reply-To` = email pengirim, jadi cukup klik Balas di inbox.
- Isi pesan tidak disimpan. Tabel `contact_log` hanya menyimpan waktu dan hash IP harian untuk membatasi 3 pesan per jam dan 10 per hari per pengunjung; catatan lebih dari 2 hari dihapus otomatis.
- Semua header email bernilai tetap, tervalidasi, atau di-encode base64, sehingga isi formulir tidak bisa menyisipkan header seperti `Bcc`.
