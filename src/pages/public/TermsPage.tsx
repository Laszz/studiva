import { Link } from 'react-router'

const sections = [
  { id: 'ruang-lingkup', label: 'Ruang lingkup dan persetujuan' },
  { id: 'akun', label: 'Akun dan keamanan' },
  { id: 'jenis-akses', label: 'Kursus lifetime dan langganan' },
  { id: 'pembayaran', label: 'Pembayaran dan aktivasi akses' },
  { id: 'refund', label: 'Refund' },
  { id: 'larangan', label: 'Penggunaan yang dilarang' },
  { id: 'kekayaan-intelektual', label: 'Kekayaan intelektual' },
  { id: 'batas-tanggung-jawab', label: 'Batas tanggung jawab' },
  { id: 'perubahan', label: 'Perubahan dan penghentian layanan' },
  { id: 'kontak', label: 'Kontak' },
]

export default function TermsPage() {
  return (
    <div className="bg-canvas">
      <section className="border-b border-border bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:py-14">
          <p className="text-sm font-semibold uppercase tracking-[0.12em] text-primary-strong">
            Legal
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-text sm:text-4xl">
            Ketentuan Penggunaan
          </h1>
          <p className="mt-4 max-w-[65ch] text-base leading-relaxed text-text-muted">
            Ketentuan ini mengatur penggunaan akun, akses kursus, pembayaran,
            refund, dan perilaku pengguna di layanan Studiva.
          </p>
          <p className="mt-4 text-sm text-text-muted">
            Terakhir diperbarui: 28 Desember 2026
          </p>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_240px] lg:py-14">
        <article className="min-w-0">
          <nav
            aria-label="Daftar isi ketentuan penggunaan"
            className="rounded-lg border border-border bg-surface p-5"
          >
            <h2 className="text-sm font-semibold uppercase tracking-[0.08em] text-text">
              Daftar isi
            </h2>
            <ol className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              {sections.map((section, index) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="text-primary-strong underline-offset-4 hover:underline"
                  >
                    {index + 1}. {section.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="mt-10 space-y-10">
            <section id="ruang-lingkup" aria-labelledby="ruang-lingkup-heading">
              <h2
                id="ruang-lingkup-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                1. Ruang lingkup dan persetujuan
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Ketentuan Penggunaan ini berlaku bagi pengunjung, Siswa, Guru,
                  dan Admin yang mengakses situs serta layanan Studiva. Dengan
                  membuat akun, menggunakan layanan, atau melakukan pembelian,
                  kamu dianggap telah membaca dan menyetujui ketentuan ini.
                </p>
                <p>
                  Ketentuan ini dibaca bersama{' '}
                  <Link
                    to="/kebijakan-privasi"
                    className="font-medium text-primary-strong underline-offset-4 hover:underline"
                  >
                    Kebijakan Privasi
                  </Link>
                  . Pengguna di bawah 18 tahun wajib menggunakan layanan dengan
                  persetujuan serta pengawasan orang tua atau wali.
                </p>
              </div>
            </section>

            <section id="akun" aria-labelledby="akun-heading">
              <h2
                id="akun-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                2. Akun dan keamanan
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Registrasi publik hanya menghasilkan akun Siswa. Role Guru dan
                  Admin hanya diberikan oleh Admin melalui proses terlindungi,
                  dan pengguna tidak dapat menaikkan role sendiri. Satu akun
                  memiliki satu role utama pada MVP.
                </p>
                <p>
                  Akun dengan status nonaktif tidak dapat melakukan operasi
                  terlindungi. Kamu bertanggung jawab menjaga kerahasiaan kata
                  sandi dan seluruh aktivitas yang dilakukan melalui akunmu.
                  Segera hubungi kontak dukungan jika mencurigai akses tidak sah.
                </p>
                <p>
                  Penghapusan akun dan retensi data transaksi mengikuti
                  Kebijakan Privasi.
                </p>
              </div>
            </section>

            <section
              id="jenis-akses"
              aria-labelledby="jenis-akses-heading"
            >
              <h2
                id="jenis-akses-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                3. Kursus lifetime dan langganan
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  <strong>Kursus lifetime</strong> dibeli satu kali dengan harga
                  tertentu. Akses diberikan setelah pembayaran tervalidasi dan
                  berlaku permanen, tidak kedaluwarsa karena status langganan.
                  Akses hanya dapat dicabut jika kursus dinonaktifkan karena
                  pelanggaran kebijakan atau alasan hukum, dan tindakan tersebut
                  dicatat di audit log.
                </p>
                <p>
                  <strong>Kursus langganan</strong> tidak dijual satuan dan dapat
                  diakses selama langganan Siswa aktif. Langganan aktif membuka
                  seluruh kursus berstatus terbit bertipe langganan. Saat
                  langganan berakhir, pemutaran materi ditutup, tetapi progres
                  dan riwayat belajar tetap tersimpan. Perpanjangan dilakukan
                  manual; tidak ada perpanjangan otomatis.
                </p>
                <p>
                  Jika kamu sebelumnya mengakses kursus melalui langganan lalu
                  membeli kursus yang sama secara lifetime, akses kursus tersebut
                  berubah menjadi lifetime. Pemeriksaan hak akses dilakukan oleh
                  server berdasarkan status pembayaran dan langganan yang sah.
                </p>
              </div>
            </section>

            <section
              id="pembayaran"
              aria-labelledby="pembayaran-heading"
            >
              <h2
                id="pembayaran-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                4. Pembayaran dan aktivasi akses
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Pesanan dibuat sebelum kamu diarahkan ke halaman pembayaran.
                  Nominal dan detail pesanan dihitung di server berdasarkan data
                  kursus atau paket. Pembayaran diproses oleh penyedia pembayaran
                  yang digunakan Studiva.
                </p>
                <p>
                  Akses tidak diberikan berdasarkan halaman sukses atau redirect
                  browser. Akses baru aktif setelah notifikasi pembayaran
                  server-ke-server tervalidasi, termasuk tanda tangan, nominal,
                  mata uang, dan ID pesanan. Pesanan yang gagal, kedaluwarsa,
                  atau dibatalkan tidak membuka akses; kamu dapat membuat
                  transaksi baru.
                </p>
                <p>
                  Jika pembayaran berhasil setelah status lokal kedaluwarsa,
                  sistem memeriksa status ke penyedia pembayaran dan menerapkan
                  hasil yang sah secara idempotent. Ketidaksesuaian dapat masuk
                  antrean pemeriksaan Admin.
                </p>
                <p>
                  Masa aktif langganan dimulai saat pembayaran tervalidasi dan
                  dihitung dari waktu server. Perpanjangan sebelum kedaluwarsa
                  menambah durasi ke tanggal kedaluwarsa saat ini, sedangkan
                  perpanjangan setelah kedaluwarsa memulai periode baru.
                </p>
                <p>
                  Transaksi pada lingkungan saat ini menggunakan Midtrans
                  Sandbox dan tidak menghasilkan pendapatan nyata.
                </p>
              </div>
            </section>

            <section id="refund" aria-labelledby="refund-heading">
              <h2
                id="refund-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                5. Refund
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Refund ditangani secara manual oleh Admin. Siswa mengajukan
                  permintaan melalui kanal bantuan yang disediakan. Admin
                  memeriksa transaksi dan kebijakan, lalu mencatat alasan,
                  nominal, status, tanggal, dan referensi proses. Catatan
                  penyedia pembayaran tidak diubah tanpa bukti dari penyedia.
                </p>
                <p>
                  Jika refund berhasil, hak akses terkait dicabut sesuai
                  kebijakan. Akses dapat tetap tersedia selama refund berstatus
                  menunggu dan dicabut setelah refund selesai.
                </p>
                <p className="rounded-md border border-warning/30 bg-warning/5 p-4 text-sm leading-relaxed">
                  <strong>Catatan kebijakan refund production:</strong> batas
                  waktu dan kelayakan refund untuk pembayaran nyata wajib
                  ditetapkan dan ditampilkan sebelum pembayaran production
                  diaktifkan.
                </p>
              </div>
            </section>

            <section id="larangan" aria-labelledby="larangan-heading">
              <h2
                id="larangan-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                6. Penggunaan yang dilarang
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>Kamu tidak boleh:</p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    membagikan, menyewakan, atau menjual akun serta hak akses
                    kepada orang lain;
                  </li>
                  <li>
                    menyalin, merekam, atau mengunduh materi kursus di luar
                    fitur resmi yang disediakan Studiva, atau membagikan serta
                    menjual kembali materi tersebut;
                  </li>
                  <li>
                    melewati pemeriksaan pembayaran, hak akses, role, kuis,
                    progres, atau sertifikat;
                  </li>
                  <li>
                    memanipulasi progres, hasil kuis, ulasan, atau data lain
                    dengan cara tidak sah;
                  </li>
                  <li>
                    mengunggah konten berbahaya, spam, ancaman, pelecehan, atau
                    konten yang melanggar hak pihak lain;
                  </li>
                  <li>
                    mengganggu, membebani, atau mengakses layanan secara tidak
                    sah, termasuk melakukan scraping atau eksploitasi keamanan;
                  </li>
                  <li>melanggar hukum dan peraturan yang berlaku.</li>
                </ul>
                <p>
                  Studiva dapat menindak pelanggaran, termasuk menghapus konten,
                  menonaktifkan akun, mencabut akses, atau mengambil langkah
                  hukum yang diperlukan.
                </p>
              </div>
            </section>

            <section
              id="kekayaan-intelektual"
              aria-labelledby="kekayaan-intelektual-heading"
            >
              <h2
                id="kekayaan-intelektual-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                7. Kekayaan intelektual
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Nama, logo, desain, teks, perangkat lunak, dan antarmuka
                  Studiva dilindungi hak kekayaan intelektual yang dimiliki
                  Studiva atau pemberi lisensinya. Materi kursus, termasuk video,
                  modul, dan kuis, dimiliki oleh Guru atau pembuatnya dan
                  digunakan di Studiva berdasarkan lisensi.
                </p>
                <p>
                  Pembelian kursus atau langganan memberi kamu hak akses pribadi,
                  terbatas, tidak eksklusif, tidak dapat dipindahtangankan, dan
                  tidak untuk penggunaan komersial selama hak aksesmu berlaku.
                  Kamu tidak boleh memperbanyak, merekam, mendistribusikan, atau
                  menjual kembali materi tersebut.
                </p>
                <p>
                  Ulasan dan konten yang kamu kirim tetap menjadi milikmu, tetapi
                  kamu memberi Studiva izin untuk menampilkan, memoderasi, dan
                  menggunakannya untuk operasional layanan. Kamu menjamin konten
                  tersebut tidak melanggar hak pihak lain.
                </p>
              </div>
            </section>

            <section
              id="batas-tanggung-jawab"
              aria-labelledby="batas-tanggung-jawab-heading"
            >
              <h2
                id="batas-tanggung-jawab-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                8. Batas tanggung jawab
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Layanan disediakan sebagaimana tersedia. Studiva berupaya
                  menjaga layanan tetap berjalan dan aman, tetapi tidak menjamin
                  layanan bebas gangguan, error, atau kehilangan data akibat
                  perangkat, jaringan, atau layanan pihak ketiga.
                </p>
                <p>
                  Studiva tidak menjamin hasil belajar, nilai ujian, atau
                  pengakuan pihak ketiga atas sertifikat. Layanan pihak ketiga
                  seperti pembayaran, pemutar video, hosting, dan email tunduk
                  pada ketentuan masing-masing penyedia.
                </p>
                <p>
                  Sejauh diizinkan hukum, Studiva tidak bertanggung jawab atas
                  kerugian tidak langsung atau insidental yang timbul dari
                  penggunaan layanan. Ketentuan ini tidak membatasi tanggung
                  jawab yang tidak dapat dibatasi menurut hukum yang berlaku.
                </p>
              </div>
            </section>

            <section
              id="perubahan"
              aria-labelledby="perubahan-heading"
            >
              <h2
                id="perubahan-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                9. Perubahan dan penghentian layanan
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Ketentuan ini dapat diperbarui mengikuti perubahan layanan atau
                  ketentuan hukum. Tanggal “Terakhir diperbarui” menunjukkan versi
                  yang berlaku. Perubahan material akan diinformasikan melalui
                  notifikasi di aplikasi dan/atau email jika tersedia.
                </p>
                <p>
                  Studiva dapat menangguhkan atau menonaktifkan akun serta akses
                  tertentu jika terjadi pelanggaran ketentuan ini. Pengelolaan
                  data setelah penghentian mengikuti Kebijakan Privasi.
                </p>
              </div>
            </section>

            <section id="kontak" aria-labelledby="kontak-heading">
              <h2
                id="kontak-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                10. Kontak
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Pertanyaan tentang Ketentuan Penggunaan dapat disampaikan
                  melalui kanal dukungan Studiva yang tersedia di aplikasi atau
                  halaman Bantuan.
                </p>
                <p>
                  Untuk permintaan terkait data pribadi, gunakan kontak pada{' '}
                  <Link
                    to="/kebijakan-privasi#kontak-privasi"
                    className="font-medium text-primary-strong underline-offset-4 hover:underline"
                  >
                    Kebijakan Privasi
                  </Link>
                  .
                </p>
              </div>
            </section>
          </div>
        </article>

        <aside className="hidden lg:block">
          <div className="sticky top-6 rounded-lg border border-border bg-surface p-4">
            <p className="text-sm font-semibold text-text">Ketentuan lain</p>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">
              Pelajari bagaimana Studiva mengelola data pribadi pengguna.
            </p>
            <Link
              to="/kebijakan-privasi"
              className="mt-3 inline-flex text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
            >
              Baca Kebijakan Privasi
            </Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
