import { EnvelopeSimple } from '@phosphor-icons/react'

const sections = [
  { id: 'ruang-lingkup', label: 'Ruang lingkup' },
  { id: 'data-dikumpulkan', label: 'Data yang dikumpulkan' },
  { id: 'tujuan-penggunaan', label: 'Tujuan penggunaan' },
  { id: 'berbagi-data', label: 'Berbagi data' },
  { id: 'retensi-data', label: 'Retensi data' },
  { id: 'keamanan-data', label: 'Keamanan data' },
  { id: 'pengguna-di-bawah-umur', label: 'Pengguna di bawah umur' },
  { id: 'hak-pengguna', label: 'Hak pengguna' },
  { id: 'cookie', label: 'Cookie dan penyimpanan lokal' },
  { id: 'perubahan-kebijakan', label: 'Perubahan kebijakan' },
  { id: 'kontak-privasi', label: 'Kontak privasi' },
]

export default function PrivacyPolicyPage() {
  return (
    <div className="bg-canvas">
      <section className="border-b border-border bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:py-14">
          <p className="text-sm font-semibold uppercase tracking-[0.12em] text-primary-strong">
            Legal
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-text sm:text-4xl">
            Kebijakan Privasi
          </h1>
          <p className="mt-4 max-w-[65ch] text-base leading-relaxed text-text-muted">
            Kebijakan ini menjelaskan data apa yang dikumpulkan Studiva, mengapa
            data tersebut digunakan, berapa lama disimpan, kepada siapa data
            dapat dibagikan, dan hak yang dapat kamu gunakan.
          </p>
          <p className="mt-4 text-sm text-text-muted">
            Terakhir diperbarui: 28 Desember 2026
          </p>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_240px] lg:py-14">
        <article className="min-w-0">
          <nav
            aria-label="Daftar isi kebijakan privasi"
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
                1. Ruang lingkup
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Kebijakan Privasi ini berlaku bagi pengunjung, Siswa, Guru,
                  dan Admin yang mengakses situs serta layanan Studiva. Kebijakan
                  ini tidak mencakup layanan pihak ketiga yang memiliki
                  kebijakan privasi sendiri.
                </p>
                <p>
                  Layanan dapat memuat tautan atau konten dari pihak ketiga,
                  termasuk pemutar video pembelajaran dan halaman pembayaran.
                  Saat kamu menggunakan layanan tersebut, pihak ketiga dapat
                  memproses data sesuai kebijakan privasi mereka.
                </p>
              </div>
            </section>

            <section
              id="data-dikumpulkan"
              aria-labelledby="data-dikumpulkan-heading"
            >
              <h2
                id="data-dikumpulkan-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                2. Data yang dikumpulkan
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Studiva mengumpulkan data yang diperlukan untuk menyediakan
                  layanan belajar:
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong>Data akun dan profil:</strong> nama lengkap, alamat
                    email, role, status akun, dan avatar bila diunggah.
                  </li>
                  <li>
                    <strong>Data kredensial:</strong> kata sandi dikelola oleh
                    layanan autentikasi dan tidak disimpan dalam bentuk teks
                    biasa. Kata sandi tidak ditampilkan kepada Guru atau Admin.
                  </li>
                  <li>
                    <strong>Data aktivitas belajar:</strong> kursus yang
                    diakses, enrollment, progres pelajaran, jawaban dan hasil
                    kuis, sertifikat, ulasan, serta riwayat akses kursus.
                  </li>
                  <li>
                    <strong>Data transaksi:</strong> order, paket langganan,
                    pembayaran, refund, status pembayaran, dan riwayat
                    transaksi. Studiva tidak menyimpan nomor kartu pembayaran
                    lengkap; pembayaran diproses oleh penyedia pembayaran.
                  </li>
                  <li>
                    <strong>Data komunikasi:</strong> pesan dan informasi yang
                    kamu kirimkan saat menghubungi dukungan atau kontak privasi.
                  </li>
                  <li>
                    <strong>Data teknis:</strong> alamat IP, jenis peramban dan
                    perangkat, waktu akses, serta log yang diperlukan untuk
                    keamanan dan operasi layanan.
                  </li>
                </ul>
                <p>
                  Kami tidak meminta data sensitif seperti data kesehatan,
                  biometrik, dokumen identitas, atau lokasi presisi untuk
                  menggunakan layanan.
                </p>
              </div>
            </section>

            <section
              id="tujuan-penggunaan"
              aria-labelledby="tujuan-penggunaan-heading"
            >
              <h2
                id="tujuan-penggunaan-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                3. Tujuan penggunaan data
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>Data digunakan untuk:</p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    membuat dan mengelola akun, termasuk verifikasi email,
                    login, dan reset kata sandi;
                  </li>
                  <li>
                    menyelenggarakan kursus, menyimpan progres belajar, menilai
                    kuis, menerbitkan sertifikat, dan menampilkan ulasan;
                  </li>
                  <li>
                    memproses order, pembayaran, langganan, refund, dan
                    memberikan akses kursus yang sesuai;
                  </li>
                  <li>
                    mengirim notifikasi dalam aplikasi serta email transaksional
                    seperti verifikasi, reset kata sandi, pembayaran, aktivasi
                    langganan, dan refund;
                  </li>
                  <li>
                    menjaga keamanan, mencegah penipuan dan penyalahgunaan,
                    melakukan audit internal, serta memenuhi kewajiban hukum;
                  </li>
                  <li>menanggapi pertanyaan dan permintaan dukungan;</li>
                  <li>
                    menyusun laporan agregat untuk memahami penggunaan layanan
                    tanpa mengungkap identitas pribadi.
                  </li>
                </ul>
                <p>
                  Studiva tidak menjual data pribadi dan tidak menggunakan data
                  pengguna untuk iklan pihak ketiga.
                </p>
              </div>
            </section>

            <section id="berbagi-data" aria-labelledby="berbagi-data-heading">
              <h2
                id="berbagi-data-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                4. Berbagi data
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Data dapat dibagikan secara terbatas kepada:
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong>Penyedia layanan teknis</strong> yang membantu
                    operasional Studiva, seperti hosting, basis data dan
                    autentikasi, pengiriman email, pembayaran, serta pemutar
                    video. Mereka hanya menerima data yang diperlukan untuk
                    menjalankan fungsinya.
                  </li>
                  <li>
                    <strong>Guru</strong> hanya menerima informasi agregat
                    tentang kursusnya, seperti jumlah peserta, tingkat
                    penyelesaian, dan estimasi pendapatan. Guru tidak diberi
                    akses untuk membuka data pribadi Siswa.
                  </li>
                  <li>
                    <strong>Admin Studiva</strong> hanya mengakses data pribadi
                    untuk kebutuhan operasional yang sah dan tercatat.
                  </li>
                  <li>
                    <strong>Pihak berwenang</strong> jika diwajibkan oleh hukum,
                    perintah pengadilan, atau diperlukan untuk melindungi hak,
                    keamanan, dan keselamatan pengguna serta Studiva.
                  </li>
                </ul>
                <p>
                  Pihak yang menerima data wajib menjaga kerahasiaan dan
                  keamanannya sesuai kontrak serta peraturan yang berlaku.
                </p>
              </div>
            </section>

            <section id="retensi-data" aria-labelledby="retensi-data-heading">
              <h2
                id="retensi-data-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                5. Retensi data
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Studiva menyimpan data hanya selama diperlukan untuk tujuan
                  pengumpulannya:
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong>Akun dan profil:</strong> selama akun aktif. Setelah
                    akun dihapus, data dihapus atau dianonimkan, kecuali data
                    yang wajib disimpan oleh hukum.
                  </li>
                  <li>
                    <strong>Transaksi, pembayaran, dan refund:</strong> selama
                    diperlukan untuk kewajiban hukum, akuntansi, perpajakan,
                    serta penyelesaian sengketa.
                  </li>
                  <li>
                    <strong>Progres belajar, kuis, sertifikat, dan ulasan:</strong>{' '}
                    selama akun aktif atau selama diperlukan untuk layanan,
                    verifikasi sertifikat, dan keabsahan ulasan.
                  </li>
                  <li>
                    <strong>Log keamanan dan audit:</strong> untuk jangka waktu
                    terbatas, lalu dihapus atau dianonimkan setelah tidak
                    diperlukan.
                  </li>
                  <li>
                    <strong>Komunikasi dukungan:</strong> selama diperlukan untuk
                    menangani permintaanmu.
                  </li>
                </ul>
                <p>
                  Jika kamu meminta penghapusan akun, kami akan menghapus atau
                  menganonimkan data yang tidak wajib disimpan dan menjelaskan
                  batasan yang berlaku.
                </p>
              </div>
            </section>

            <section id="keamanan-data" aria-labelledby="keamanan-data-heading">
              <h2
                id="keamanan-data-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                6. Keamanan data
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Studiva menggunakan koneksi HTTPS pada lingkungan produksi,
                  kontrol akses berbasis peran, aturan keamanan tingkat basis
                  data, dan pembatasan akses sesuai kebutuhan operasional.
                </p>
                <p>
                  Tidak ada layanan yang sepenuhnya bebas risiko. Jika kamu
                  mencurigai akses tidak sah ke akunmu, segera hubungi kontak
                  privasi agar kami dapat membantu mengamankan akun.
                </p>
              </div>
            </section>

            <section
              id="pengguna-di-bawah-umur"
              aria-labelledby="pengguna-di-bawah-umur-heading"
            >
              <h2
                id="pengguna-di-bawah-umur-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                7. Pengguna di bawah umur dan persetujuan
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Studiva ditujukan untuk siswa SMP dan SMA, termasuk pengguna
                  yang berusia di bawah 18 tahun. Pengguna di bawah 18 tahun
                  wajib mendaftar dan menggunakan layanan dengan persetujuan
                  serta pengawasan orang tua atau wali.
                </p>
                <p>
                  Orang tua atau wali dapat menghubungi kontak privasi untuk
                  menanyakan data anak, meminta akses, atau meminta penghapusan
                  data.
                </p>
                <p>
                  Sebelum peluncuran publik, mekanisme persetujuan, komunikasi,
                  dan pemrosesan data untuk pengguna di bawah umur ditinjau
                  sesuai peraturan yang berlaku.
                </p>
              </div>
            </section>

            <section id="hak-pengguna" aria-labelledby="hak-pengguna-heading">
              <h2
                id="hak-pengguna-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                8. Hak pengguna
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>Sesuai hukum yang berlaku, kamu dapat:</p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>meminta informasi dan salinan data pribadimu;</li>
                  <li>memperbaiki data yang tidak akurat atau tidak lengkap;</li>
                  <li>meminta penghapusan akun dan data pribadi;</li>
                  <li>
                    membatasi atau menolak pemrosesan tertentu, termasuk
                    menarik persetujuan yang telah diberikan;
                  </li>
                  <li>
                    mengajukan pertanyaan atau keluhan mengenai pemrosesan data.
                  </li>
                </ul>
                <p>
                  Untuk menggunakan hak tersebut, hubungi kontak privasi. Kami
                  dapat memverifikasi identitas sebelum menindaklanjuti
                  permintaan. Permintaan yang mengganggu hak orang lain atau
                  bertentangan dengan kewajiban hukum dapat ditolak sebagian
                  atau seluruhnya dengan penjelasan.
                </p>
                <p>
                  Kamu juga dapat mengajukan pengaduan kepada otoritas
                  perlindungan data yang berwenang.
                </p>
              </div>
            </section>

            <section id="cookie" aria-labelledby="cookie-heading">
              <h2
                id="cookie-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                9. Cookie dan penyimpanan lokal
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Studiva menggunakan cookie atau penyimpanan lokal yang
                  diperlukan untuk menjaga sesi login, keamanan, dan preferensi
                  dasar. Kami tidak menggunakan cookie iklan atau pelacakan
                  lintas situs.
                </p>
                <p>
                  Menonaktifkan penyimpanan yang diperlukan dapat membuat fitur
                  login dan layanan lain tidak berfungsi. Pemutar video pihak
                  ketiga dapat memuat cookie sesuai kebijakan penyedianya.
                </p>
              </div>
            </section>

            <section
              id="perubahan-kebijakan"
              aria-labelledby="perubahan-kebijakan-heading"
            >
              <h2
                id="perubahan-kebijakan-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                10. Perubahan kebijakan
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Kebijakan ini dapat diperbarui mengikuti perubahan layanan
                  atau ketentuan hukum. Tanggal “Terakhir diperbarui” di bagian
                  atas menunjukkan versi yang berlaku.
                </p>
                <p>
                  Perubahan material akan diinformasikan melalui notifikasi di
                  aplikasi dan/atau email jika tersedia.
                </p>
              </div>
            </section>

            <section
              id="kontak-privasi"
              aria-labelledby="kontak-privasi-heading"
            >
              <h2
                id="kontak-privasi-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                11. Kontak privasi
              </h2>
              <div className="mt-3 max-w-[65ch] space-y-3 text-base leading-relaxed text-text">
                <p>
                  Untuk pertanyaan, permintaan, atau keluhan terkait privasi dan
                  data pribadi, hubungi:
                </p>
                <p>
                  <a
                    href="mailto:privasi@studiva.id?subject=Pertanyaan%20Privasi%20Studiva"
                    className="inline-flex items-center gap-2 font-semibold text-primary-strong underline-offset-4 hover:underline"
                  >
                    <EnvelopeSimple size={18} aria-hidden="true" />
                    privasi@studiva.id
                  </a>
                </p>
                <p className="text-sm text-text-muted">
                  Sertakan alamat email akun dan detail permintaan agar dapat
                  ditindaklanjuti.
                </p>
              </div>
            </section>
          </div>

        </article>

        <aside className="hidden lg:block">
          <div className="sticky top-6 rounded-lg border border-border bg-surface p-4">
            <p className="text-sm font-semibold text-text">Butuh bantuan?</p>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">
              Pertanyaan tentang data pribadi dapat dikirim ke kontak privasi.
            </p>
            <a
              href="mailto:privasi@studiva.id?subject=Pertanyaan%20Privasi%20Studiva"
              className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
            >
              <EnvelopeSimple size={16} aria-hidden="true" />
              privasi@studiva.id
            </a>
          </div>
        </aside>
      </div>
    </div>
  )
}
