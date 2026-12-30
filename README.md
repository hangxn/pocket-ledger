# Pocket Ledger

[Catat keuangan](https://hangxn.github.io/pocket-ledger/) dalam bahasa Indonesia. Pilih bulan, catat pemasukan, pengeluaran atau tabungan, lalu ketuk transaksi untuk mengubah atau menghapusnya. Ketuk kartu tabungan untuk mengatur target bulanan.

Saldo bulanan = pemasukan − pengeluaran − tabungan. Catatan lama dalam USD tetap dalam USD. Pilih Rp atau USD untuk melihat dan mencatat transaksi terpisah. Tidak ada konversi otomatis.

Buka Pengaturan untuk mengurangi gerakan atau mematikan efek komik. Data tersimpan secara lokal, terpisah antara browser dan aplikasi Android. Menghapus data situs atau aplikasi akan menghapus catatan.

## Menjalankan aplikasi

Buka `index.html` bersama `style.css` dan `ledger.js` dalam folder yang sama. GitHub Pages menerbitkan isi cabang `main`. GitHub Actions membuat APK debug pada setiap push ke `main`. Unduh artefak `pocket-ledger-debug-apk` dan ekstrak `app-debug.apk`. Kunci debug bisa berubah antarbuild sehingga Android dapat menolak pembaruan.
