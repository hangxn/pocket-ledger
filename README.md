# Tap Saku

[Catat keuangan](https://hangxn.github.io/pocket-ledger/) dalam bahasa Indonesia. Pilih bulan, catat pemasukan, pengeluaran atau tabungan, lalu ketuk transaksi untuk mengubah atau menghapusnya.

Saat pertama dibuka, aplikasi meminta masuk dengan Google. Google Drive menyimpan data di folder aplikasi privat (`appDataFolder`), jadi data tidak muncul sebagai file biasa di Drive. Tombol **Gunakan perangkat ini saja** tersedia bila kamu tidak ingin menghubungkan akun.

## Menyiapkan Google Drive

1. Buka [Google Cloud Console](https://console.cloud.google.com/), buat atau pilih project.
2. Aktifkan **Google Drive API**.
3. Konfigurasi OAuth consent screen sebagai **External** dan tambahkan akun Google sebagai test user.
4. Buat **OAuth client ID → Web application**.
5. Tambahkan `https://hangxn.github.io` ke **Authorized JavaScript origins**.
6. Ganti nilai placeholder di `google-drive-config.js` dengan Client ID tersebut, lalu push file itu ke repository.

Client ID boleh berada di frontend. Jangan menaruh client secret, API key privat, refresh token, atau service-account JSON di repository. Aplikasi meminta `openid` untuk memisahkan catatan akun dan `drive.appdata` untuk cadangan. Mulai dari **Pengaturan → Cadangkan ke Drive** atau **Pulihkan cadangan terbaru**. Setiap cadangan membuat snapshot terpisah. Pemulihan meminta konfirmasi sebelum mengganti transaksi akun di perangkat. Catatan mode lokal tetap terpisah. Cadangan Drive versi web tidak otomatis tersinkronisasi, dan APK berjalan dalam mode lokal karena Google tidak mendukung alur OAuth web di WebView tertanam.

Saldo bulanan = pemasukan − pengeluaran − tabungan. Catatan lama dalam USD tetap dalam USD. Pilih Rp atau USD untuk melihat dan mencatat transaksi terpisah. Tidak ada konversi otomatis.

Buka Pengaturan untuk mengurangi gerakan atau mematikan efek komik. Data tersimpan secara lokal, terpisah antara browser dan aplikasi Android. Menghapus data situs atau aplikasi akan menghapus catatan.

## Menjalankan aplikasi

Buka `index.html` bersama file JavaScript dan CSS di folder yang sama. GitHub Pages menerbitkan isi cabang `main`. GitHub Actions membuat APK debug pada setiap push ke `main`. Unduh artefak `tap-saku-debug-apk` dan ekstrak `app-debug.apk`. Kunci debug bisa berubah antarbuild sehingga Android dapat menolak pembaruan.
