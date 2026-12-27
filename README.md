# DISKOMINFO Inventaris — Frontend

Frontend React + Vite + CSS berdasarkan screenshot desain Figma yang diberikan.

## Menjalankan project
1. Install Node.js versi LTS.
2. Ekstrak folder project.
3. Buka terminal pada folder project.
4. Jalankan `npm install`.
5. Jalankan `npm run dev`.
6. Buka alamat lokal yang ditampilkan Vite (biasanya http://localhost:5173).

## Alur antar halaman
1. Admin: buka sesi inventarisasi, lalu tambah atau import aset.
2. Pegawai: Inventarisasi (cek fisik), pindahkan aset, usulkan penghapusan.
3. Admin: tutup sesi.
4. Pimpinan: setujui hasil (berita acara dibuat otomatis) dan usulan penghapusan.

Data tersimpan di localStorage, jadi tiap peran bisa dibuka di tab berbeda pada browser yang sama. Untuk mengosongkan, hapus data situs di browser.

## Untuk backend
Semua akses data ada di `src/api.js`. Ganti isi tiap fungsinya dengan panggilan API; tampilan tidak perlu diubah.
Yang masih harus dibuat di server: autentikasi (sekarang login menerima apa saja), pengecekan hak akses per peran, penyimpanan data, dan pembacaan file .xlsx/.xls.
