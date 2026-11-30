# Panduan Instalasi Celah

Celah gratis untuk macOS, Windows, dan Linux. Installer Celah belum ditandatangani sertifikat pengembang berbayar, jadi macOS dan Windows akan menampilkan peringatan keamanan saat pertama kali dibuka. Peringatan itu normal untuk aplikasi open-source yang belum bersertifikat. Panduan ini menunjukkan cara melewatinya dengan aman, langkah demi langkah.

> **Unduh hanya dari celah.org atau halaman rilis resmi di GitHub** (github.com/est57/celah-research-gap). Jangan memakai installer dari situs lain, grup chat, atau tautan pendek, karena isinya tidak bisa dipastikan sama.

## Pilih file yang tepat

| Sistem | File | Keterangan |
| --- | --- | --- |
| macOS Apple Silicon (M1, M2, M3, M4, dan setelahnya) | `Celah_x.y.z_aarch64.dmg` | Sebagian besar Mac sejak akhir 2020 |
| macOS Intel | `Celah_x.y.z_x64.dmg` | Mac lama dengan prosesor Intel |
| Windows 10/11 (64-bit) | `Celah_x.y.z_x64-setup.exe` | Disarankan untuk kebanyakan pengguna |
| Windows (paket MSI) | `Celah_x.y.z_x64_en-US.msi` | Untuk pemasangan oleh admin IT |
| Linux (semua distro) | `Celah_x.y.z_amd64.AppImage` | Tanpa instalasi, langsung dijalankan |
| Ubuntu, Debian, Linux Mint | `Celah_x.y.z_amd64.deb` | Terpasang di menu aplikasi |
| Fedora, RHEL, openSUSE | `Celah-x.y.z-1.x86_64.rpm` | Terpasang di menu aplikasi |

`x.y.z` adalah nomor versi, misalnya `0.1.3`. Tombol unduh di celah.org otomatis memilih file yang sesuai dengan komputer Anda.

**Mac Anda Apple Silicon atau Intel?** Klik logo Apple di pojok kiri atas, pilih **Tentang Mac Ini** (*About This Mac*). Bila tertulis **Chip: Apple M…**, pilih Apple Silicon. Bila tertulis **Prosesor: Intel…**, pilih Intel.

## macOS

1. Buka file `.dmg` yang sudah diunduh (biasanya di folder **Unduhan**).
2. Di jendela yang muncul, seret ikon **Celah** ke folder **Applications**.
3. Buka folder **Applications** lalu klik dua kali **Celah**.
4. Muncul pesan bahwa Celah **tidak dapat dibuka karena Apple tidak dapat memeriksanya** (atau *pengembang tidak dikenal*). Klik **Selesai** atau **OK**. Jangan klik *Pindahkan ke Sampah*.
5. Buka **Pengaturan Sistem** (*System Settings*) › **Privasi & Keamanan** (*Privacy & Security*).
6. Gulir ke bagian **Keamanan**. Di sana tertulis bahwa Celah diblokir. Klik **Tetap Buka** (*Open Anyway*).
7. Masukkan kata sandi Mac atau gunakan Touch ID, lalu klik **Tetap Buka** sekali lagi.

Langkah ini hanya perlu dilakukan sekali. Berikutnya Celah langsung terbuka seperti aplikasi biasa.

> Tombol **Tetap Buka** hanya muncul selama sekitar satu jam setelah Anda mencoba membuka Celah. Bila tidak terlihat, ulangi langkah 3, lalu kembali ke Privasi & Keamanan.

### Bila muncul pesan "Celah rusak dan tidak dapat dibuka"

Pesan ini kadang muncul di Mac Intel. File-nya tidak rusak; macOS hanya menandai aplikasi yang diunduh dari internet. Hapus tanda itu lewat Terminal:

1. Pastikan Celah sudah ada di folder **Applications**.
2. Buka **Terminal** (cari "Terminal" lewat Spotlight, Cmd + Spasi).
3. Salin perintah di bawah, tempel di Terminal, lalu tekan Enter:

```
xattr -dr com.apple.quarantine /Applications/Celah.app
```

4. Buka Celah lagi dari folder Applications.

## Windows

1. Buka file `Celah_x.y.z_x64-setup.exe` yang sudah diunduh.
2. Bila browser memperingatkan bahwa file *jarang diunduh*, pilih **Simpan** atau **Tetap simpan** (di Edge: klik **…** › **Simpan** › **Tampilkan selengkapnya** › **Tetap simpan**).
3. Muncul layar biru **Windows melindungi PC Anda** (*Windows protected your PC*). Klik tulisan **Info selengkapnya** (*More info*).
4. Klik tombol **Tetap jalankan** (*Run anyway*) yang muncul di bawah.
5. Ikuti langkah installer: **Next**, pilih lokasi (biarkan bawaan), lalu **Install**. Tidak perlu hak administrator.
6. Setelah selesai, buka Celah dari **Start Menu** atau ikon di desktop.

Bila Windows meminta memasang **Microsoft Edge WebView2**, izinkan. Komponen ini dibutuhkan untuk menampilkan antarmuka Celah dan biasanya sudah ada di Windows 10/11.

> Antivirus selain Windows Defender kadang mengkarantina installer baru yang belum dikenal. Bila installer hilang setelah diunduh, buka antivirus Anda, pulihkan file Celah dari karantina, lalu tandai sebagai aman.

## Linux

### AppImage (semua distro)

1. Buka Terminal di folder tempat file diunduh, lalu jadikan file bisa dijalankan:

```
chmod +x Celah_*_amd64.AppImage
```

2. Jalankan:

```
./Celah_*_amd64.AppImage
```

Cara lain tanpa Terminal: klik kanan file › **Properties** › **Permissions** › centang **Allow executing file as program**, lalu klik dua kali file-nya.

Bila muncul pesan tentang **FUSE** atau **libfuse.so.2**, pasang paketnya dulu. Di Ubuntu 22.04: `sudo apt install libfuse2`. Di Ubuntu 24.04 ke atas: `sudo apt install libfuse2t64`.

### Ubuntu, Debian, Linux Mint (.deb)

```
sudo apt install ./Celah_*_amd64.deb
```

Setelah itu Celah ada di menu aplikasi.

### Fedora, RHEL, openSUSE (.rpm)

```
sudo dnf install ./Celah-*.x86_64.rpm
```

Di openSUSE: `sudo zypper install ./Celah-*.x86_64.rpm`.

## Setelah terpasang

- Ikuti layar **Alur kerja** yang muncul pertama kali. Panduan pemakaian lengkap ada di halaman [Panduan](/panduan/).
- **Pembaruan**: buka **Pengaturan › Tentang › Periksa pembaruan**. Celah mengunduh dan memasang versi baru sendiri, jadi Anda tidak perlu mengulang langkah keamanan di atas.

## Menghapus Celah

- **macOS**: seret **Celah** dari folder Applications ke **Sampah**.
- **Windows**: **Pengaturan › Aplikasi › Aplikasi terinstal**, cari **Celah**, lalu **Uninstal**.
- **Linux**: hapus file AppImage, atau jalankan `sudo apt remove celah` / `sudo dnf remove celah`.

Data proyek tidak ikut terhapus. Lokasinya terlihat di **Pengaturan › Tentang** sebelum aplikasi dihapus; buat cadangan lewat **Koleksi & impor › Ekspor & cadangan** bila ingin menyimpannya.

## Masih bermasalah?

| Gejala | Penyelesaian |
| --- | --- |
| Tombol **Tetap Buka** tidak ada di macOS | Buka Celah sekali lagi dari Applications, lalu langsung cek Privasi & Keamanan |
| macOS: "Celah rusak" | Jalankan perintah `xattr` di bagian macOS |
| Windows: tidak ada tombol **Tetap jalankan** | Klik dulu tulisan **Info selengkapnya** |
| Windows: installer hilang setelah diunduh | Pulihkan dari karantina antivirus |
| Linux: AppImage tidak mau jalan | Pastikan sudah `chmod +x` dan paket FUSE terpasang |
| Aplikasi terbuka tapi layarnya kosong (Windows) | Pasang Microsoft Edge WebView2 dari situs Microsoft |

Belum terselesaikan? Laporkan di [GitHub Issues](https://github.com/est57/celah-research-gap/issues). Sertakan sistem operasi dan pesan yang muncul.
