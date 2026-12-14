// ===== SAMBUNGKAN KE FIREBASE =====
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// ===== PERAN DAN MENU =====
const PERAN = { menunggu: 'Nonaktif', admin: 'Admin', bendahara: 'Bendahara', kepala: 'Kepala Madrasah', wali: 'Wali Murid' };
const MENU = {
  admin: ['Beranda', 'Pemasukan', 'Pengeluaran', 'SPP', 'Anggaran', 'Laporan', 'Akun'],
  bendahara: ['Beranda', 'Pemasukan', 'Pengeluaran', 'SPP', 'Anggaran', 'Laporan'],
  kepala: ['Beranda', 'Anggaran', 'Laporan'],
  wali: ['SPP Anak']
};
const HALAMAN = {};
const $ = s => document.querySelector(s);
const aman = t => String(t || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let akun = null;
let sedangDaftar = false;
let berhentiPantau = null;

const PESAN = {
  'auth/email-already-in-use': 'Email ini sudah terdaftar. Silakan masuk.',
  'auth/invalid-credential': 'Email atau password salah.',
  'auth/invalid-email': 'Format email salah.',
  'auth/weak-password': 'Password minimal 6 karakter.',
  'auth/network-request-failed': 'Periksa koneksi internet.'
};
const gagal = err => alert(PESAN[err.code] || 'Gagal: ' + err.message);

// ===== PINDAH FORM =====
const tampilForm = daftar => { $('#formDaftar').hidden = !daftar; $('#formLogin').hidden = daftar; };
$('#keDaftar').onclick = e => { e.preventDefault(); tampilForm(true); };
$('#keLogin').onclick = e => { e.preventDefault(); tampilForm(false); };

// ===== DAFTAR =====
$('#formDaftar').onsubmit = async e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  if (f.sebagai === 'wali' && !f.nis.trim()) return alert('Wali murid wajib mengisi NIS anak.');
  sedangDaftar = true;
  try {
    const hasil = await auth.createUserWithEmailAndPassword(f.email, f.pass);
    await db.collection('users').doc(hasil.user.uid).set({
      nama: f.nama.trim(), email: hasil.user.email, sebagai: f.sebagai, nis: f.nis.trim(), peran: f.sebagai, kode: f.kode.trim()
    });
    location.reload();
  } catch (err) {
    if (err.code === 'permission-denied') {
      await auth.currentUser.delete();
      alert('Kode rahasia salah. Silakan daftar ulang.');
    } else gagal(err);
    sedangDaftar = false;
  }
};

// ===== MASUK, LUPA PASSWORD, KELUAR =====
$('#formLogin').onsubmit = e => {
  e.preventDefault();
  auth.signInWithEmailAndPassword(e.target.email.value, e.target.pass.value).catch(gagal);
};
$('#lupa').onclick = e => {
  e.preventDefault();
  const email = $('#formLogin').email.value;
  if (!email) return alert('Isi dulu kolom email, lalu klik Lupa password.');
  auth.sendPasswordResetEmail(email).then(() => alert('Kalau email terdaftar, tautan ganti password akan dikirim. Cek juga folder spam.')).catch(gagal);
};
$('#keluar').onclick = async () => {
  if (berhentiPantau) berhentiPantau();
  await auth.signOut();
  location.reload();
};

// ===== CEK SIAPA YANG MASUK =====
auth.onAuthStateChanged(user => {
  if (berhentiPantau) berhentiPantau();
  if (!user) return;
  const ref = db.collection('users').doc(user.uid);
  berhentiPantau = ref.onSnapshot(snap => {
    if (sedangDaftar) return;
    if (!snap.exists) {
      if (!snap.metadata.fromCache) alert('Data akun tidak ditemukan. Hubungi admin.');
      return;
    }
    const d = snap.data();
    if (akun && akun.peran === d.peran) return;
    akun = { uid: user.uid, ...d };
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#siapa').textContent = `${d.nama} (${PERAN[d.peran]})`;
    if (MENU[d.peran]) return buka(MENU[d.peran][0]);
    $('#menu').innerHTML = '';
    $('#isi').innerHTML = '<div class="kartu"><h2>Akun belum aktif</h2><p>Hubungi admin.</p></div>';
  }, gagal);
});

// ===== PINDAH MENU =====
function buka(halaman) {
  $('#menu').innerHTML = MENU[akun.peran]
    .map(m => `<button class="${m === halaman ? 'aktif' : ''}">${m}</button>`).join('');
  document.querySelectorAll('#menu button').forEach(b => b.onclick = () => buka(b.textContent));

  if (HALAMAN[halaman]) HALAMAN[halaman]();
  else $('#isi').innerHTML = `<div class="kartu"><h2>${halaman}</h2><p>Belum dibuat.</p></div>`;
}

// ===== MENU AKUN (khusus admin) =====
HALAMAN.Akun = async () => {
  const hasil = await db.collection('users').get();
  $('#isi').innerHTML = '<h2>Kelola akun</h2>' + hasil.docs.map(doc => {
    const u = doc.data();
    const pilihan = Object.entries(PERAN).map(([k, v]) => `<option value="${k}" ${k === u.peran ? 'selected' : ''}>${v}</option>`).join('');
    return `<div class="kartu"><b>${aman(u.nama)}</b><br>${aman(u.email)}
      <p class="catatan">Mendaftar sebagai: ${aman(PERAN[u.sebagai])}${u.nis ? ', NIS ' + aman(u.nis) : ''}</p>
      <select data-id="${doc.id}" ${doc.id === akun.uid ? 'disabled' : ''}>${pilihan}</select></div>`;
  }).join('');
  document.querySelectorAll('#isi select').forEach(s => s.onchange = () =>
    db.collection('users').doc(s.dataset.id).update({ peran: s.value })
      .then(() => alert('Peran disimpan.')).catch(gagal));
};

// ===== BAGIAN 3: BERANDA, PEMASUKAN, PENGELUARAN =====
const KATEGORI = {
  masuk: ['Dana BOS', 'Infaq/Donasi', 'Uang Pendaftaran', 'Bantuan Yayasan', 'Bantuan Pemda', 'Lain-lain'],
  keluar: ['Honor Guru', 'ATK', 'Listrik & Air', 'Sarana Prasarana', 'Kegiatan', 'Lain-lain']
};
const rp = n => 'Rp' + Number(n).toLocaleString('id-ID');
const hariIni = () => new Date().toLocaleDateString('sv'); // TAHUN-BULAN-TANGGAL
const jumlahkan = (daftar, jenis) => daftar.filter(t => t.jenis === jenis).reduce((a, t) => a + t.jumlah, 0);
const masihDi = nama => $('#menu .aktif').textContent === nama;

async function ambilTransaksi() {
  const hasil = await db.collection('transaksi').get();
  return hasil.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.tanggal.localeCompare(a.tanggal));
}

HALAMAN.Beranda = async () => {
  $('#isi').innerHTML = '<div class="kartu">Memuat...</div>';
  try {
    const d = await ambilTransaksi();
    if (!masihDi('Beranda')) return;
    const m = jumlahkan(d, 'masuk'), k = jumlahkan(d, 'keluar');
    const bulan = [...new Set(d.map(t => t.tanggal.slice(0, 7)))].sort().slice(-6)
      .map(b => {
        const isi = d.filter(t => t.tanggal.startsWith(b));
        return { b, m: jumlahkan(isi, 'masuk'), k: jumlahkan(isi, 'keluar') };
      });
    const maks = Math.max(1, ...bulan.flatMap(x => [x.m, x.k]));
    const grafik = bulan.map(x => `<div class="baris"><b>${x.b}</b>
      <div class="batang" style="width:${x.m / maks * 100}%"></div>Masuk ${rp(x.m)}
      <div class="batang keluar" style="width:${x.k / maks * 100}%"></div>Keluar ${rp(x.k)}</div>`).join('');
    $('#isi').innerHTML = `
      <div class="ringkas">
        <div class="kartu">Total pemasukan<b>${rp(m)}</b></div>
        <div class="kartu">Total pengeluaran<b>${rp(k)}</b></div>
        <div class="kartu">Saldo kas<b>${rp(m - k)}</b></div>
      </div>
      <div class="kartu"><h2>Grafik bulanan</h2>${grafik || '<p class="catatan">Belum ada transaksi.</p>'}</div>`;
  } catch (err) { gagal(err); }
};

async function halamanTransaksi(jenis, nama) {
  $('#isi').innerHTML = `
    <form id="f" class="kartu"><h2>Catat ${nama}</h2>
      <label>Tanggal <input type="date" name="tanggal" value="${hariIni()}" required></label>
      <label>Kategori <select name="kategori">${KATEGORI[jenis].map(k => `<option>${k}</option>`).join('')}</select></label>
      <label>Jumlah (Rp) <input type="number" name="jumlah" min="1" required></label>
      <label>Keterangan <input name="ket"></label>
      <button>Simpan</button>
    </form>
    <div class="kartu"><h2>Riwayat ${nama}</h2><div id="riwayat">Memuat...</div></div>`;

  $('#f').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    e.target.querySelector('button').disabled = true; // cegah tersimpan dua kali
    try {
      await db.collection('transaksi').add({ ...f, jenis, jumlah: Number(f.jumlah) });
      buka(nama);
    } catch (err) { gagal(err); e.target.querySelector('button').disabled = false; }
  };

  try {
    const d = (await ambilTransaksi()).filter(t => t.jenis === jenis);
    if (!masihDi(nama)) return;
    $('#riwayat').innerHTML = d.length ? `<div class="gulir"><table><tr><th>Tanggal</th><th>Uraian</th><th class="angka">Jumlah</th><th></th></tr>
      ${d.map(t => `<tr><td>${aman(t.tanggal)}</td><td>${aman(t.kategori)}<br><span class="catatan">${aman(t.ket)}</span></td>
      <td class="angka">${rp(t.jumlah)}</td><td><button class="hapus" data-id="${t.id}">Hapus</button></td></tr>`).join('')}
      </table></div>` : '<p class="catatan">Belum ada data.</p>';
    document.querySelectorAll('.hapus').forEach(b => b.onclick = () => {
      if (confirm('Hapus transaksi ini?'))
        db.collection('transaksi').doc(b.dataset.id).delete().then(() => buka(nama)).catch(gagal);
    });
  } catch (err) { gagal(err); }
}

HALAMAN.Pemasukan = () => halamanTransaksi('masuk', 'Pemasukan');
HALAMAN.Pengeluaran = () => halamanTransaksi('keluar', 'Pengeluaran');

// ===== BAGIAN 4: PEMBAYARAN SPP =====
// Catatan: 'santri' di bawah adalah nama penyimpanan di database (jangan diubah)
HALAMAN.SPP = async () => {
  $('#isi').innerHTML = '<div class="kartu">Memuat...</div>';
  try {
    const siswa = (await db.collection('santri').get()).docs.map(d => ({ nis: d.id, ...d.data() }));
    const transaksi = await ambilTransaksi();
    if (!masihDi('SPP')) return;
    const periode = hariIni().slice(0, 7);
    const lunas = nis => transaksi.some(t => t.nis === nis && t.periode === periode);

    $('#isi').innerHTML = `
      <form id="fs" class="kartu"><h2>Tambah siswa</h2>
        <label>NIS (angka) <input name="nis" pattern="[0-9]+" inputmode="numeric" required></label>
        <label>Nama <input name="nama" required></label>
        <label>Kelas <input name="kelas" placeholder="X-1 / XI IPA 1 / XII IPS 1" required></label>
        <label>SPP per bulan (Rp) <input type="number" name="spp" min="1" required></label>
        <button>Tambah</button>
      </form>
      ${siswa.length ? `<form id="fb" class="kartu"><h2>Bayar SPP</h2>
        <label>Siswa <select name="nis">${siswa.map(s => `<option value="${aman(s.nis)}">${aman(s.nama)} (${aman(s.kelas)}) - ${rp(s.spp)}</option>`).join('')}</select></label>
        <label>Untuk bulan <input type="month" name="periode" value="${periode}" required></label>
        <button>Catat pembayaran</button>
      </form>` : ''}
      <div class="kartu"><h2>Status SPP ${periode}</h2><div class="gulir"><table>
        <tr><th>NIS</th><th>Nama</th><th>Status</th><th></th></tr>
        ${siswa.map(s => `<tr><td>${aman(s.nis)}</td><td>${aman(s.nama)}<br><span class="catatan">${aman(s.kelas)}</span></td>
          <td>${lunas(s.nis) ? '✅ Lunas' : '❌ Belum'}</td><td><button class="hapus" data-id="${aman(s.nis)}">Hapus</button></td></tr>`).join('')}
      </table></div></div>`;

    $('#fs').onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      if (siswa.some(s => s.nis === f.nis)) return alert('NIS sudah terdaftar.');
      try {
        await db.collection('santri').doc(f.nis).set({ nama: f.nama.trim(), kelas: f.kelas.trim(), spp: Number(f.spp) });
        buka('SPP');
      } catch (err) { gagal(err); }
    };

    if ($('#fb')) $('#fb').onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const s = siswa.find(x => x.nis === f.nis);
      if (transaksi.some(t => t.nis === f.nis && t.periode === f.periode)) return alert('SPP bulan itu sudah lunas.');
      e.target.querySelector('button').disabled = true;
      try {
        await db.collection('transaksi').doc(`spp_${f.nis}_${f.periode}`).set({
          jenis: 'masuk', kategori: 'SPP', tanggal: hariIni(), jumlah: s.spp,
          ket: `${s.nama} - ${f.periode}`, nis: f.nis, periode: f.periode
        });
        alert('Pembayaran tersimpan.');
        buka('SPP');
      } catch (err) { gagal(err); }
    };

    document.querySelectorAll('.hapus').forEach(b => b.onclick = () => {
      if (confirm('Hapus data siswa ini? Riwayat pembayarannya tetap ada.'))
        db.collection('santri').doc(b.dataset.id).delete().then(() => buka('SPP')).catch(gagal);
    });
  } catch (err) { gagal(err); }
};

// Halaman khusus wali murid
HALAMAN['SPP Anak'] = async () => {
  if (!akun.nis) return $('#isi').innerHTML = '<div class="kartu">NIS belum diisi. Hubungi admin.</div>';
  $('#isi').innerHTML = '<div class="kartu">Memuat...</div>';
  try {
    const anak = await db.collection('santri').doc(akun.nis).get();
    const hasil = await db.collection('transaksi').where('nis', '==', akun.nis).get();
    const riwayat = hasil.docs.map(d => d.data()).sort((a, b) => b.periode.localeCompare(a.periode));
    const periode = hariIni().slice(0, 7);
    $('#isi').innerHTML = `
      <div class="kartu"><h2>${anak.exists ? aman(anak.data().nama) + ' (' + aman(anak.data().kelas) + ')' : 'NIS ' + aman(akun.nis) + ' belum terdaftar'}</h2>
        SPP bulan ${periode}: ${riwayat.some(t => t.periode === periode) ? '✅ Lunas' : '❌ Belum dibayar'}</div>
      <div class="kartu"><h2>Riwayat pembayaran</h2>
        ${riwayat.length ? `<table><tr><th>Bulan</th><th>Dibayar</th><th class="angka">Jumlah</th></tr>
        ${riwayat.map(t => `<tr><td>${aman(t.periode)}</td><td>${aman(t.tanggal)}</td><td class="angka">${rp(t.jumlah)}</td></tr>`).join('')}</table>`
        : '<p class="catatan">Belum ada pembayaran.</p>'}</div>`;
  } catch (err) { gagal(err); }
};

// ===== BAGIAN 5: ANGGARAN =====
HALAMAN.Anggaran = async () => {
  $('#isi').innerHTML = '<div class="kartu">Memuat...</div>';
  try {
    const anggaran = {};
    (await db.collection('anggaran').get()).docs.forEach(d => anggaran[d.id] = d.data().jumlah);
    const tahun = hariIni().slice(0, 4);
    const keluar = (await ambilTransaksi()).filter(t => t.jenis === 'keluar' && t.tanggal.startsWith(tahun));
    if (!masihDi('Anggaran')) return;
    const kunci = k => k.replace(/\//g, '-');

    const grafik = KATEGORI.keluar.map(k => {
      const batas = anggaran[kunci(k)] || 0;
      const pakai = keluar.filter(t => t.kategori === k).reduce((a, t) => a + t.jumlah, 0);
      const lebar = batas ? Math.min(pakai / batas * 100, 100) : (pakai ? 100 : 0);
      return `<div class="baris"><b>${k}</b><br>Terpakai ${rp(pakai)} dari ${rp(batas)}${batas ? ` (${Math.round(pakai / batas * 100)}%)` : ''}
        <div class="batang ${pakai > batas ? 'lebih' : ''}" style="width:${lebar}%"></div></div>`;
    }).join('');

    const bolehUbah = ['admin', 'bendahara'].includes(akun.peran);
    $('#isi').innerHTML = `
      ${bolehUbah ? `<form id="fa" class="kartu"><h2>Atur anggaran tahunan</h2>
        <label>Kategori <select name="kategori">${KATEGORI.keluar.map(k => `<option>${k}</option>`).join('')}</select></label>
        <label>Anggaran (Rp) <input type="number" name="jumlah" min="0" required></label>
        <button>Simpan</button></form>` : ''}
      <div class="kartu"><h2>Grafik anggaran ${tahun}</h2>${grafik}</div>`;

    if ($('#fa')) $('#fa').onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      try {
        await db.collection('anggaran').doc(kunci(f.kategori)).set({ jumlah: Number(f.jumlah) });
        buka('Anggaran');
      } catch (err) { gagal(err); }
    };
  } catch (err) { gagal(err); }
};

// ===== BAGIAN 5: LAPORAN =====
HALAMAN.Laporan = async () => {
  $('#isi').innerHTML = '<div class="kartu">Memuat...</div>';
  try {
    const semua = await ambilTransaksi();
    if (!masihDi('Laporan')) return;
    $('#isi').innerHTML = `
      <div class="kartu filter"><label>Bulan <input type="month" id="bulan" value="${hariIni().slice(0, 7)}"></label>
        <button id="cetak">Cetak / Simpan PDF</button></div>
      <div id="hasil"></div>`;
    const tampil = () => {
      const b = $('#bulan').value;
      const d = semua.filter(t => t.tanggal.startsWith(b));
      const lalu = semua.filter(t => t.tanggal.slice(0, 7) < b);
      const awal = jumlahkan(lalu, 'masuk') - jumlahkan(lalu, 'keluar');
      const m = jumlahkan(d, 'masuk'), k = jumlahkan(d, 'keluar');
      $('#hasil').innerHTML = `
        <div class="kartu"><h2>Laporan Keuangan MA Nahdlatul Ulama ${aman(b)}</h2>
          <table><tr><td>Saldo awal</td><td class="angka">${rp(awal)}</td></tr>
          <tr><td>Pemasukan</td><td class="angka">${rp(m)}</td></tr>
          <tr><td>Pengeluaran</td><td class="angka">${rp(k)}</td></tr>
          <tr><th>Saldo akhir</th><th class="angka">${rp(awal + m - k)}</th></tr></table></div>
        <div class="kartu"><h2>Rincian</h2><div class="gulir"><table><tr><th>Tanggal</th><th>Uraian</th><th class="angka">Jumlah</th></tr>
          ${d.map(t => `<tr><td>${aman(t.tanggal)}</td><td>${aman(t.kategori)}<br><span class="catatan">${aman(t.ket)}</span></td>
          <td class="angka">${t.jenis === 'masuk' ? '+' : '−'}${rp(t.jumlah)}</td></tr>`).join('')}</table></div></div>`;
    };
    $('#bulan').onchange = tampil;
    $('#cetak').onclick = () => print();
    tampil();
  } catch (err) { gagal(err); }
};
// ===== TOMBOL LIHAT PASSWORD =====
const ikonMata = dicoret => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block">
  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>${dicoret ? '<path d="M3 3l18 18"/>' : ''}</svg>`;
document.querySelectorAll('input[type=password]').forEach(input => {
  const baris = document.createElement('span');
  baris.style.cssText = 'display:flex; gap:6px; align-items:stretch';
  const tombol = document.createElement('button');
  tombol.type = 'button';
  tombol.className = 'garis';
  tombol.innerHTML = ikonMata(false);
  tombol.style.borderColor = '#c4d3cb';
  tombol.style.color = '#16231d';
  tombol.title = 'Lihat password';
  tombol.style.marginTop = '4px';
  tombol.onclick = () => {
    const tersembunyi = input.type === 'password';
    input.type = tersembunyi ? 'text' : 'password';
    tombol.innerHTML = ikonMata(tersembunyi);
  };
  input.replaceWith(baris);
  baris.append(input, tombol);
});

// ===== DAFTAR KELAS DAN DATA SISWA =====
const KELAS = [];
['10', '11', '12'].forEach(t => ['IPA', 'IPS'].forEach(j => [1, 2, 3].forEach(n => KELAS.push(`${t} ${j} ${n}`))));

// nama karangan: 90 putra dan 90 putri, semuanya berbeda
const PUTRA = `Ahmad Fauzi,Bagas Pratama,Chairul Anwar,Daffa Alfarizi,Eko Saputra,Farhan Maulana,Galih Wicaksono,Hafiz Ramadhan,Ilham Kurniawan,Jaka Permana,
Kevin Ardiansyah,Lukman Hakim,Muhammad Rizki,Naufal Hidayat,Oki Setiawan,Panji Nugroho,Qomarudin Yahya,Rafli Akbar,Satria Wibowo,Taufik Ismail,
Umar Faruq,Vino Mahendra,Wahyu Santoso,Yusuf Abdillah,Zaki Mubarok,Abdul Ghofur,Bima Sakti,Candra Wijaya,Dimas Anggara,Erlangga Putra,
Fikri Haikal,Gilang Permadi,Haikal Firmansyah,Irfan Nasrullah,Joko Susilo,Khairul Azmi,Latif Burhanuddin,Maulana Yusron,Nanda Febrian,Iqbal Ramadani,
Prasetyo Adi,Rendi Gunawan,Syahrul Huda,Teguh Prakoso,Ulil Absor,Aditya Nugraha,Bayu Segara,Cahyo Utomo,Doni Kusuma,Edi Purnomo,
Fajar Siddiq,Guntur Laksono,Hendra Wijanarko,Imam Syafii,Januar Rahman,Krisna Aji,Lutfi Aziz,Miftahul Ulum,Nizar Zulkarnain,Ridwan Kamaludin,
Sofyan Arif,Tri Handoko,Alif Baihaqi,Bintang Ramadhito,Damar Jati,Fadil Mursyid,Ghani Abdurrahman,Hamzah Nawawi,Idris Marzuki,Jamal Mustofa,
Kafi Munawar,Mahfud Sidik,Nabil Athallah,Raihan Alfath,Sahrul Gunawan,Tegar Pamungkas,Wildan Firdaus,Yoga Pangestu,Zainul Arifin,Anwar Sanusi,
Arya Dwipa,Busyro Karim,Dzikri Alamsyah,Fathur Rozi,Habib Lazuardi,Ihsan Kamil,Mizan Hanafi,Reza Fahlevi,Salman Alfarisi,Wafiq Amrullah`;
const PUTRI = `Siti Aisyah,Aulia Rahma,Bunga Lestari,Cantika Dewi,Dinda Safitri,Elsa Maharani,Fitri Handayani,Ghina Salsabila,Hana Khairunnisa,Intan Permatasari,
Jihan Nabila,Kartika Sari,Laila Fadhilah,Maya Anggraini,Nur Halimah,Olivia Zahra,Putri Ayuningtyas,Qonita Lutfiah,Rina Wulandari,Salwa Azizah,
Tiara Andini,Umi Kulsum,Vina Melati,Wulan Sasmita,Yasmin Fauziah,Zahra Amelia,Alya Nurjanah,Bella Oktaviani,Citra Kirana,Dewi Anjani,
Erna Susanti,Farah Adila,Gita Puspita,Hilda Mufidah,Indah Cahyani,Kamila Husna,Lina Marlina,Mutiara Hasanah,Nadia Ulfa,Okta Pertiwi,
Rahmawati Dwi,Sekar Arum,Talitha Sakhi,Ulfa Mardiyah,Winda Astuti,Amanda Nur,Balqis Humaira,Cici Rahmadani,Desi Ratnasari,Evi Nurlaela,
Fadia Zulfa,Hafsah Munawaroh,Isna Fauzia,Khadijah Maryam,Lutfia Hanum,Meisya Aurelia,Nabila Syakira,Puji Rahayu,Raisa Amira,Safira Ramadhani,
Tsania Mardhiyah,Vera Yuliana,Widya Ningsih,Yuni Astari,Zulaikha Nur,Anisa Fitriani,Bilqis Nadhifa,Dian Purnamasari,Fauziah Rizqi,Hanifah Zahira,
Ika Novitasari,Kirana Larasati,Luluk Maknunah,Nisrina Aqila,Rosa Damayanti,Shofia Zahwa,Uswatun Khasanah,Wahyuni Sri,Zakiyah Darojat,Aida Mursyida,
Azkia Syifa,Faiza Kamalia,Hasna Luthfiyah,Najwa Kamila,Rifda Amalina,Syifa Aulina,Wardah Maulidia,Novi Kurniasih,Melani Putri,Ratna Juwita`;

function siswaContoh() {
  const putra = PUTRA.split(',').map(s => s.trim()), putri = PUTRI.split(',').map(s => s.trim());
  const urut = { 10: 0, 11: 0, 12: 0 };
  const tahun = { 10: 2026, 11: 2025, 12: 2024 };
  const spp = { 10: 150000, 11: 160000, 12: 175000 };
  return KELAS.flatMap((kelas, k) => Array.from({ length: 10 }, (_, i) => {
    const t = kelas.slice(0, 2);
    const nama = (i % 2 === 0 ? putra : putri)[k * 5 + Math.floor(i / 2)];
    return { nis: `${tahun[t]}${String(++urut[t]).padStart(3, '0')}`, nama, kelas, spp: spp[t] };
  }));
}

const sppDasar = HALAMAN.SPP;
HALAMAN.SPP = async () => {
  await sppDasar();
  if (!masihDi('SPP') || !$('#fs')) return;
  const pilihanKelas = KELAS.map(k => `<option>${k}</option>`).join('');

  // Tambah siswa dibuat kecil (terbuka kalau diklik) dan pindah ke bawah
  const form = $('#fs');
  form.querySelector('h2').remove();
  form.querySelector('[name=kelas]').outerHTML = `<select name="kelas" required>${pilihanKelas}</select>`;
  form.className = '';
  form.style.marginTop = '12px';
  const lipat = document.createElement('details');
  lipat.className = 'kartu';
  lipat.innerHTML = '<summary style="cursor:pointer">➕ Tambah siswa baru</summary>';
  lipat.append(form);
  $('#isi').append(lipat);

  // Tabel siswa dirapikan
  const tabel = $('#isi table');
  const baris = [...tabel.querySelectorAll('tr')].slice(1).map(tr => {
    const [kNis, kNama, kStatus, kHapus] = tr.children;
    const kelas = kNama.querySelector('.catatan').textContent;
    kNama.innerHTML = `<b>${aman(kNama.firstChild.textContent)}</b><br><span class="catatan">${aman(kNis.textContent)} · ${aman(kelas)}</span>`;
    kStatus.style.whiteSpace = 'nowrap';
    const tombol = kHapus.querySelector('button');
    tombol.textContent = '✕';
    kHapus.style.textAlign = 'right';
    tr.dataset.kelas = kelas;
    return tr;
  });
  tabel.querySelector('tr').innerHTML = '<th>No</th><th>Nama siswa</th><th>Status</th><th></th>';
  baris.forEach(tr => tr.firstElementChild.style.width = '32px');
  const nomori = () => baris.filter(tr => !tr.hidden).forEach((tr, i) => tr.firstElementChild.textContent = i + 1);
  nomori();

  // Saringan kelas di bagian atas
  $('#isi').insertAdjacentHTML('afterbegin', `<div class="kartu">
    <label>Pilih kelas <select id="saring"><option value="">Semua kelas</option>${pilihanKelas}</select></label>
    <button id="isiContoh" class="garis" style="color:#0f6b4f;font-size:.8rem">Isi ulang data siswa contoh</button></div>`);

  const semua = $('#fb') ? [...$('#fb [name=nis]').options] : [];
  $('#saring').onchange = () => {
    const k = $('#saring').value;
    baris.forEach(tr => tr.hidden = k !== '' && tr.dataset.kelas !== k);
    nomori();
    if ($('#fb')) $('#fb [name=nis]').replaceChildren(...semua.filter(o => k === '' || o.textContent.includes(`(${k})`)));
  };

  $('#isiContoh').onclick = async () => {
    if (!confirm('Isi 180 siswa contoh? Data siswa dengan NIS yang sama akan diganti.')) return;
    $('#isiContoh').disabled = true;
    try {
      const paket = db.batch();
      siswaContoh().forEach(({ nis, ...isi }) => paket.set(db.collection('santri').doc(nis), isi));
      await paket.commit();
      alert('180 siswa tersimpan.');
      buka('SPP');
    } catch (err) { gagal(err); }
  };
};

// ===== NAMA BULAN DI STATUS SPP =====
const sppRapi = HALAMAN.SPP;
HALAMAN.SPP = async () => {
  await sppRapi();
  const judul = [...document.querySelectorAll('#isi h2')].find(h => h.textContent.startsWith('Status SPP'));
  if (judul) judul.textContent = 'Status SPP ' + new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
};

// ===== TAGIHAN DAN BUKTI PEMBAYARAN =====
const namaBulan = p => new Date(p + '-01T00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
const STATUS_BUKTI = { menunggu: '⏳ Menunggu diperiksa', diterima: '✅ Diterima', ditolak: '❌ Ditolak, kirim ulang' };

// foto diperkecil dulu supaya muat disimpan di database
function kecilkanFoto(file) {
  return new Promise((selesai, batal) => {
    const gambar = new Image();
    gambar.onload = () => {
      const skala = Math.min(1, 1000 / Math.max(gambar.width, gambar.height));
      const kanvas = document.createElement('canvas');
      kanvas.width = gambar.width * skala;
      kanvas.height = gambar.height * skala;
      const k = kanvas.getContext('2d');
      k.fillStyle = '#fff';
      k.fillRect(0, 0, kanvas.width, kanvas.height);
      k.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
      URL.revokeObjectURL(gambar.src);
      selesai(kanvas.toDataURL('image/jpeg', 0.6));
    };
    gambar.onerror = () => batal(new Error('File harus berupa foto (JPG atau PNG).'));
    gambar.src = URL.createObjectURL(file);
  });
}

const lihatFoto = b => `<details><summary style="cursor:pointer">Lihat bukti</summary>
  <img src="${aman(b.foto)}" alt="Bukti pembayaran" style="max-width:100%;margin-top:8px"></details>`;

// ----- Halaman wali murid -----
HALAMAN['SPP Anak'] = async () => {
  if (!akun.nis) return $('#isi').innerHTML = '<div class="kartu">NIS belum diisi. Hubungi admin.</div>';
  $('#isi').innerHTML = '<div class="kartu">Memuat...</div>';
  try {
    const anak = await db.collection('santri').doc(akun.nis).get();
    if (!anak.exists) return $('#isi').innerHTML = `<div class="kartu">NIS ${aman(akun.nis)} belum terdaftar. Hubungi bendahara.</div>`;
    const s = anak.data();
    const bayar = (await db.collection('transaksi').where('nis', '==', akun.nis).get()).docs.map(d => d.data())
      .sort((a, b) => b.periode.localeCompare(a.periode));
    const bukti = (await db.collection('bukti').where('nis', '==', akun.nis).get()).docs.map(d => d.data())
      .sort((a, b) => b.periode.localeCompare(a.periode));
    const periode = hariIni().slice(0, 7);
    const lunas = p => bayar.some(t => t.periode === p);

    $('#isi').innerHTML = `
      <div class="kartu"><h2>${aman(s.nama)} (${aman(s.kelas)})</h2>
        Tagihan SPP ${namaBulan(periode)}
        <b style="display:block;font-size:1.6rem">${rp(lunas(periode) ? 0 : s.spp)}</b>
        ${lunas(periode) ? '✅ Lunas' : '❌ Belum dibayar'}
        <p class="catatan">SPP per bulan: ${rp(s.spp)}</p></div>
      <form id="fk" class="kartu"><h2>Kirim bukti pembayaran</h2>
        <label>Untuk bulan <input type="month" name="periode" value="${periode}" required></label>
        <label>Foto bukti (struk atau transfer) <input type="file" name="foto" accept="image/*" required></label>
        <button>Kirim bukti</button></form>
      <div class="kartu"><h2>Bukti terkirim</h2>${bukti.map(b => `<div class="baris"><b>${namaBulan(b.periode)}</b><br>${STATUS_BUKTI[b.status]}${lihatFoto(b)}</div>`).join('') || '<p class="catatan">Belum ada.</p>'}</div>
      <div class="kartu"><h2>Riwayat pembayaran</h2>
        ${bayar.length ? `<table><tr><th>Bulan</th><th>Dibayar</th><th class="angka">Jumlah</th></tr>
        ${bayar.map(t => `<tr><td>${namaBulan(t.periode)}</td><td>${aman(t.tanggal)}</td><td class="angka">${rp(t.jumlah)}</td></tr>`).join('')}</table>`
        : '<p class="catatan">Belum ada pembayaran.</p>'}</div>`;

    $('#fk').onsubmit = async e => {
      e.preventDefault();
      const p = e.target.periode.value;
      if (lunas(p)) return alert('SPP bulan itu sudah lunas.');
      const tombol = e.target.querySelector('button');
      tombol.disabled = true;
      try {
        const foto = await kecilkanFoto(e.target.foto.files[0]);
        await db.collection('bukti').doc(`${akun.nis}_${p}`).set({ nis: akun.nis, periode: p, foto, status: 'menunggu' });
        alert('Bukti terkirim. Tunggu diperiksa bendahara.');
        buka('SPP Anak');
      } catch (err) { gagal(err); tombol.disabled = false; }
    };
  } catch (err) { gagal(err); }
};

// ----- Pemeriksaan bukti oleh bendahara/admin (di menu SPP) -----
const sppSebelumBukti = HALAMAN.SPP;
HALAMAN.SPP = async () => {
  await sppSebelumBukti();
  if (!masihDi('SPP')) return;
  try {
    const daftar = (await db.collection('bukti').where('status', '==', 'menunggu').get()).docs.map(d => ({ id: d.id, ...d.data() }));
    const siswa = {};
    (await db.collection('santri').get()).docs.forEach(d => siswa[d.id] = d.data());
    if (!masihDi('SPP') || $('#periksa')) return;
    $('#isi').insertAdjacentHTML('afterbegin', `<div class="kartu" id="periksa"><h2>Bukti masuk (${daftar.length})</h2>
      ${daftar.map((b, i) => `<div class="baris"><b>${aman(siswa[b.nis] ? siswa[b.nis].nama : b.nis)}</b><br>${namaBulan(b.periode)}${siswa[b.nis] ? ' · ' + rp(siswa[b.nis].spp) : ''}
        ${lihatFoto(b)}<button data-i="${i}" data-aksi="diterima">Terima</button>
        <button data-i="${i}" data-aksi="ditolak" style="background:#b3261e">Tolak</button></div>`).join('') || '<p class="catatan">Tidak ada bukti yang menunggu.</p>'}</div>`);

    document.querySelectorAll('#periksa button').forEach(t => t.onclick = async () => {
      const b = daftar[t.dataset.i], s = siswa[b.nis], status = t.dataset.aksi;
      if (status === 'diterima' && !s) return alert('NIS ini belum terdaftar sebagai siswa.');
      if (!confirm(status === 'diterima' ? 'Terima bukti dan catat sebagai lunas?' : 'Tolak bukti ini?')) return;
      t.disabled = true;
      try {
        if (status === 'diterima') {
          const catatan = db.collection('transaksi').doc(`spp_${b.nis}_${b.periode}`);
          if (!(await catatan.get()).exists) await catatan.set({
            jenis: 'masuk', kategori: 'SPP', tanggal: hariIni(), jumlah: s.spp,
            ket: `${s.nama} - ${b.periode}`, nis: b.nis, periode: b.periode
          });
        }
        await db.collection('bukti').doc(b.id).update({ status });
        buka('SPP');
      } catch (err) { gagal(err); }
    });
  } catch (err) { gagal(err); }
};

// ===== DATA CONTOH PEMASUKAN DAN PENGELUARAN =====
async function isiContohKas() {
  const data = [];
  ['2026-10', '2026-11', '2026-12'].forEach(b => data.push(
    ['masuk', `${b}-01`, 'Dana BOS', 15000000],
    ['masuk', `${b}-05`, 'Infaq/Donasi', 1500000],
    ['masuk', `${b}-08`, 'Bantuan Yayasan', 3000000],
    ['keluar', `${b}-02`, 'Honor Guru', 9000000],
    ['keluar', `${b}-04`, 'Listrik & Air', 850000],
    ['keluar', `${b}-07`, 'ATK', 600000],
    ['keluar', `${b}-10`, 'Sarana Prasarana', 2000000],
    ['keluar', `${b}-12`, 'Kegiatan', 1200000]
  ));
  const paket = db.batch();
  data.forEach(([jenis, tanggal, kategori, jumlah], i) =>
    paket.set(db.collection('transaksi').doc('contoh_' + i), { jenis, tanggal, kategori, jumlah, ket: 'Data contoh' }));
  await paket.commit();
}

['Pemasukan', 'Pengeluaran'].forEach(nama => {
  const asli = HALAMAN[nama];
  HALAMAN[nama] = async () => {
    await asli();
    if (!masihDi(nama) || $('#contohKas')) return;
    $('#isi').insertAdjacentHTML('afterbegin', '<button id="contohKas" class="garis" style="color:#0f6b4f;margin-bottom:12px">Isi data contoh (Okt - Des)</button>');
    $('#contohKas').onclick = async () => {
      if (!confirm('Masukkan data contoh pemasukan dan pengeluaran?')) return;
      try { await isiContohKas(); alert('Data contoh tersimpan.'); buka(nama); } catch (err) { gagal(err); }
    };
  };
});

// ===== BERANDA DENGAN DIAGRAM BATANG =====
document.head.insertAdjacentHTML('beforeend', `<style>
  .diagram { display: flex; align-items: flex-end; justify-content: space-around; gap: 8px; height: 250px; border-bottom: 2px solid rgba(123,47,247,.35); }
  .grup { flex: 1; max-width: 120px; height: 100%; display: flex; align-items: flex-end; justify-content: center; gap: 6px; }
  .tiang { width: 42%; max-width: 38px; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; }
  .tiang small { font-size: .68rem; font-weight: 700; margin-bottom: 4px; white-space: nowrap; }
  .tiang i { width: 100%; min-height: 4px; border-radius: 999px 999px 6px 6px; box-shadow: 0 4px 14px rgba(123,47,247,.35); animation: naik .9s ease-out; transform-origin: bottom; }
  .masuk { background: linear-gradient(180deg, #b06bff, #6a1fd0); }
  .keluar { background: linear-gradient(180deg, #ff9ccf, #d6338a); }
  .bulan { display: flex; justify-content: space-around; gap: 8px; margin-top: 8px; font-size: .8rem; font-weight: 700; text-align: center; }
  .bulan span { flex: 1; max-width: 120px; }
  .legenda { display: flex; justify-content: center; gap: 18px; margin: 4px 0 14px; font-size: .8rem; }
  .legenda b::before { content: ''; display: inline-block; width: 11px; height: 11px; border-radius: 50%; margin-right: 6px; background: #6a1fd0; }
  .legenda b + b::before { background: #d6338a; }
  @keyframes naik { from { transform: scaleY(0); } to { transform: scaleY(1); } }
</style>`);

const singkat = n => n >= 1e6 ? (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt'
  : n >= 1e3 ? Math.round(n / 1e3) + ' rb' : String(n);

HALAMAN.Beranda = async () => {
  $('#isi').innerHTML = '<div class="kartu">Memuat...</div>';
  try {
    const d = await ambilTransaksi();
    if (!masihDi('Beranda')) return;
    const m = jumlahkan(d, 'masuk'), k = jumlahkan(d, 'keluar');
    const data = [...new Set(d.map(t => t.tanggal.slice(0, 7)))].sort().slice(-4).map(b => {
      const isi = d.filter(t => t.tanggal.startsWith(b));
      return { nama: new Date(b + '-01T00:00').toLocaleDateString('id-ID', { month: 'short', year: 'numeric' }), m: jumlahkan(isi, 'masuk'), k: jumlahkan(isi, 'keluar') };
    });
    const maks = Math.max(1, ...data.flatMap(x => [x.m, x.k]));
    const tiang = (nilai, jenis) => `<div class="tiang"><small>${singkat(nilai)}</small><i class="${jenis}" style="height:${nilai / maks * 85}%"></i></div>`;

    $('#isi').innerHTML = `
      <div class="ringkas">
        <div class="kartu">💰 Total pemasukan<b>${rp(m)}</b></div>
        <div class="kartu">💸 Total pengeluaran<b>${rp(k)}</b></div>
        <div class="kartu">🏦 Saldo kas<b>${rp(m - k)}</b></div>
      </div>
      <div class="kartu"><h2>Diagram keuangan bulanan</h2>
        ${data.length ? `<div class="legenda"><b>Pemasukan</b><b>Pengeluaran</b></div>
        <div class="diagram">${data.map(x => `<div class="grup">${tiang(x.m, 'masuk')}${tiang(x.k, 'keluar')}</div>`).join('')}</div>
        <div class="bulan">${data.map(x => `<span>${x.nama}</span>`).join('')}</div>`
        : '<p class="catatan">Belum ada transaksi.</p>'}
      </div>`;
  } catch (err) { gagal(err); }
};

// ===== SEMBUNYIKAN TULISAN DATA CONTOH =====
document.head.insertAdjacentHTML('beforeend', '<style>#contohKas, #isiContoh { display: none !important; }</style>');
new MutationObserver(() => {
  document.querySelectorAll('#isi .catatan').forEach(el => {
    if (el.textContent === 'Data contoh') el.textContent = '';
  });
}).observe($('#isi'), { childList: true, subtree: true });

// ===== ANGGARAN DENGAN DIAGRAM BATANG =====
document.head.insertAdjacentHTML('beforeend', `<style>
  .diagram.anggaran { min-width: 480px; gap: 4px; }
  .anggaran .grup { gap: 3px; }
  .anggaran .tiang small { font-size: .6rem; }
  .tiang i.lewat { background: linear-gradient(180deg, #ff7a7a, #b3261e); }
  .bulan.anggaran { min-width: 480px; gap: 4px; font-size: .7rem; }
</style>`);

HALAMAN.Anggaran = async () => {
  $('#isi').innerHTML = '<div class="kartu">Memuat...</div>';
  try {
    const anggaran = {};
    (await db.collection('anggaran').get()).docs.forEach(d => anggaran[d.id] = d.data().jumlah);
    const tahun = hariIni().slice(0, 4);
    const keluar = (await ambilTransaksi()).filter(t => t.jenis === 'keluar' && t.tanggal.startsWith(tahun));
    if (!masihDi('Anggaran')) return;
    const kunci = k => k.replace(/\//g, '-');
    const data = KATEGORI.keluar.map(k => ({
      nama: k, batas: anggaran[kunci(k)] || 0,
      pakai: keluar.filter(t => t.kategori === k).reduce((a, t) => a + t.jumlah, 0)
    }));
    const maks = Math.max(1, ...data.flatMap(x => [x.batas, x.pakai]));
    const tiang = (nilai, kelas) => `<div class="tiang"><small>${singkat(nilai)}</small><i class="${kelas}" style="height:${nilai / maks * 85}%"></i></div>`;
    const lewat = x => x.batas > 0 && x.pakai > x.batas;
    const bolehUbah = ['admin', 'bendahara'].includes(akun.peran);

    $('#isi').innerHTML = `
      <div class="kartu"><h2>Diagram anggaran ${tahun}</h2>
        <div class="legenda"><b>Anggaran</b><b>Terpakai</b></div>
        <div class="gulir">
          <div class="diagram anggaran">${data.map(x => `<div class="grup">${tiang(x.batas, 'masuk')}${tiang(x.pakai, lewat(x) ? 'lewat' : 'keluar')}</div>`).join('')}</div>
          <div class="bulan anggaran">${data.map(x => `<span>${x.nama}</span>`).join('')}</div>
        </div>
      </div>
      <div class="kartu"><h2>Rincian</h2><table><tr><th>Kategori</th><th class="angka">Terpakai</th></tr>
        ${data.map(x => `<tr><td>${x.nama}</td><td class="angka">${x.batas ? Math.round(x.pakai / x.batas * 100) + '%' + (lewat(x) ? ' ⚠️ lewat' : '') : 'belum diatur'}</td></tr>`).join('')}
      </table></div>
      ${bolehUbah ? `<form id="fa" class="kartu"><h2>Atur anggaran tahunan</h2>
        <label>Kategori <select name="kategori">${KATEGORI.keluar.map(k => `<option>${k}</option>`).join('')}</select></label>
        <label>Anggaran (Rp) <input type="number" name="jumlah" min="0" required></label>
        <button>Simpan</button></form>` : ''}`;

    if ($('#fa')) $('#fa').onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      try {
        await db.collection('anggaran').doc(kunci(f.kategori)).set({ jumlah: Number(f.jumlah) });
        buka('Anggaran');
      } catch (err) { gagal(err); }
    };
  } catch (err) { gagal(err); }
};
// ===== BENDAHARA = ADMIN =====
PERAN.admin = 'Bendahara (Admin)';
PERAN.bendahara = 'Bendahara (Admin)';
MENU.bendahara = MENU.admin;

const opsiDaftar = document.querySelector('#formDaftar option[value="bendahara"]');
if (opsiDaftar) opsiDaftar.textContent = 'Bendahara (Admin)';

// Di menu Akun, tampilkan pilihan Bendahara (Admin) satu saja
const akunSebelumnya = HALAMAN.Akun;
HALAMAN.Akun = async () => {
  await akunSebelumnya();
  document.querySelectorAll('#isi select').forEach(s => {
    const lama = s.querySelector('option[value="admin"]');
    if (!lama) return;
    if (lama.selected) s.value = 'bendahara';
    lama.remove();
  });
};