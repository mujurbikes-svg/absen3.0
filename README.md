# Absensi Toko

Aplikasi absensi pegawai untuk satu HP Android. Jalan offline, data tersimpan terenkripsi di HP, tanpa server.

## Memasang

1. Buat repository baru di GitHub (Public), lalu unggah **isi** folder ini, termasuk folder `js`, `fonts`, dan `icons`.
2. Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)` → Save.
3. Buka alamat yang muncul di Chrome HP → menu titik tiga → *Tambahkan ke layar utama* / *Instal aplikasi*.
4. Buka aplikasi dari ikonnya, buat kata sandi, dan simpan kode pemulihan di luar HP.
5. Di Beranda, ketuk *Impor data sistem lama* dan pilih file backup.

**Jangan unggah file backup ke GitHub.** Repository hanya berisi kode aplikasi.

## Format tempel daftar

    Andi, 07:21
    Siti, 08:00, lembur
    Budi, Lembur
    Doni, Masuk
    Rina, 07:55, pulang 12:30 sakit

## Aturan hitung

- Telat bila lebih dari 5 menit setelah jam shift; yang dihitung seluruh menitnya.
- Tidak masuk Senin–Jumat = izin, Sabtu–Minggu = bolos.
- Toko tutup = hadir, tanpa telat. Pulang awal = tetap hadir.
- Tanggal yang belum diinput sama sekali, hari ini, dan hari di luar masa pencatatan pegawai tidak dihitung izin/bolos.

## Kata sandi

Diminta setiap 30 hari atau setelah keluar (Atur → Minta kata sandi). Di antaranya, keamanan bergantung pada kunci layar HP.

## Memperbarui

Setiap ada file yang berubah, naikkan `VERSI` di `sw.js`. HP menampilkan tombol *Perbarui* saat aplikasi dibuka dengan internet.
