import { createClient } from 'jsr:@supabase/supabase-js@2'
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'npm:pdf-lib@1.17.1'
import { corsHeaders } from '../_shared/cors.ts'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const SIGNED_URL_TTL_SECONDS = 60
const CERTIFICATE_BUCKET = 'certificates'
const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

type SupabaseClient = ReturnType<typeof createClient>

type CertificateRow = {
  id: string
  user_id: string
  course_id: string
  certificate_number: string
  issued_at: string
  file_path: string | null
  revoked_at: string | null
}

type CertificateDetails = {
  certificate: CertificateRow
  studentName: string
  courseTitle: string
  teacherName: string
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  })
}

function cleanText(value: unknown, fallback: string): string {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
  if (!text) return fallback
  return text
    .normalize('NFC')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?')
}

function formatDateId(iso: string): string {
  const jakarta = new Date(new Date(iso).getTime() + 7 * 60 * 60 * 1000)
  return `${jakarta.getUTCDate()} ${
    MONTHS_ID[jakarta.getUTCMonth()]
  } ${jakarta.getUTCFullYear()}`
}

function wrapAllLines(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate
      continue
    }
    if (current) {
      lines.push(current)
      current = ''
    }
    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      current = word
      continue
    }
    let chunk = ''
    for (const char of word) {
      const next = chunk + char
      if (font.widthOfTextAtSize(next, size) <= maxWidth) {
        chunk = next
      } else {
        if (chunk) lines.push(chunk)
        chunk = char
      }
    }
    current = chunk
  }
  if (current) lines.push(current)
  return lines
}

function truncateLines(
  lines: string[],
  font: PDFFont,
  size: number,
  maxWidth: number,
  maxLines: number,
): string[] {
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  let last = kept[maxLines - 1]
  while (
    last.length > 1 &&
    font.widthOfTextAtSize(`${last}...`, size) > maxWidth
  ) {
    last = last.slice(0, -1)
  }
  kept[maxLines - 1] = `${last.replace(/[.,;:\s]+$/, '')}...`
  return kept
}

function fittedLines(
  text: string,
  font: PDFFont,
  maxSize: number,
  minSize: number,
  maxWidth: number,
  maxLines: number,
): { size: number; lines: string[] } {
  for (let size = maxSize; size > minSize; size -= 1) {
    const lines = wrapAllLines(text, font, size, maxWidth)
    if (lines.length <= maxLines) return { size, lines }
  }
  const wrappedAtMin = wrapAllLines(text, font, minSize, maxWidth)
  return {
    size: minSize,
    lines: truncateLines(wrappedAtMin, font, minSize, maxWidth, maxLines),
  }
}

function drawCentered(
  page: PDFPage,
  text: string,
  font: PDFFont,
  size: number,
  color: ReturnType<typeof rgb>,
  y: number,
  width: number,
) {
  const textWidth = font.widthOfTextAtSize(text, size)
  page.drawText(text, { x: (width - textWidth) / 2, y, size, font, color })
}

async function buildCertificatePdf(details: CertificateDetails) {
  const { certificate, studentName, courseTitle, teacherName } = details
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([841.89, 595.28])
  const { width, height } = page.getSize()
  const sans = await pdf.embedFont(StandardFonts.Helvetica)
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const serif = await pdf.embedFont(StandardFonts.TimesRoman)
  const serifBold = await pdf.embedFont(StandardFonts.TimesRomanBold)

  const navy = rgb(0.09, 0.23, 0.34)
  const ink = rgb(0.12, 0.15, 0.18)
  const muted = rgb(0.38, 0.43, 0.47)
  const gold = rgb(0.68, 0.52, 0.25)
  const cream = rgb(0.976, 0.965, 0.941)

  pdf.setTitle(`Sertifikat ${certificate.certificate_number}`)
  pdf.setAuthor('Studiva')
  pdf.setSubject(`Sertifikat penyelesaian kursus ${courseTitle}`)
  pdf.setCreator('Studiva')
  pdf.setProducer('Studiva')
  const issuedDate = new Date(certificate.issued_at)
  pdf.setCreationDate(issuedDate)
  pdf.setModificationDate(issuedDate)

  page.drawRectangle({ x: 0, y: 0, width, height, color: cream })
  page.drawRectangle({
    x: 26,
    y: 26,
    width: width - 52,
    height: height - 52,
    borderColor: navy,
    borderWidth: 2,
  })
  page.drawRectangle({
    x: 34,
    y: 34,
    width: width - 68,
    height: height - 68,
    borderColor: gold,
    borderWidth: 0.8,
  })

  page.drawRectangle({
    x: width / 2 - 18,
    y: 532,
    width: 36,
    height: 5,
    color: gold,
  })
  drawCentered(page, 'STUDIVA', sansBold, 21, navy, 502, width)
  drawCentered(page, 'Platform Pembelajaran Online', sans, 9.5, muted, 485, width)
  page.drawLine({
    start: { x: width / 2 - 46, y: 470 },
    end: { x: width / 2 + 46, y: 470 },
    thickness: 1.2,
    color: gold,
  })

  drawCentered(page, 'SERTIFIKAT', serifBold, 42, navy, 418, width)
  drawCentered(page, 'Penyelesaian Kursus', sans, 12.5, muted, 392, width)
  drawCentered(page, 'Diberikan kepada', sans, 11, ink, 348, width)

  const nameBlock = fittedLines(studentName, serifBold, 29, 17, width - 190, 2)
  let nameY = 316
  for (const line of nameBlock.lines) {
    drawCentered(page, line, serifBold, nameBlock.size, navy, nameY, width)
    nameY -= nameBlock.size + 8
  }
  const underlineY = nameY + 4
  page.drawLine({
    start: { x: width / 2 - 150, y: underlineY },
    end: { x: width / 2 + 150, y: underlineY },
    thickness: 1,
    color: gold,
  })

  let cursorY = underlineY - 30
  drawCentered(
    page,
    'atas keberhasilan menyelesaikan kursus',
    sans,
    10.5,
    muted,
    cursorY,
    width,
  )
  cursorY -= 38

  const titleBlock = fittedLines(courseTitle, serifBold, 21, 14, width - 260, 2)
  for (const line of titleBlock.lines) {
    drawCentered(page, line, serifBold, titleBlock.size, ink, cursorY, width)
    cursorY -= titleBlock.size + 7
  }

  const columnY = cursorY - 18
  const leftX = width * 0.29
  const rightX = width * 0.71
  page.drawLine({
    start: { x: width / 2, y: columnY - 40 },
    end: { x: width / 2, y: columnY + 8 },
    thickness: 0.6,
    color: gold,
  })
  page.drawText('GURU/PENYELENGGARA', {
    x: leftX - sansBold.widthOfTextAtSize('GURU/PENYELENGGARA', 8.5) / 2,
    y: columnY,
    size: 8.5,
    font: sansBold,
    color: muted,
  })
  const teacherBlock = fittedLines(teacherName, sansBold, 12.5, 9, 270, 2)
  let teacherY = columnY - 19
  for (const line of teacherBlock.lines) {
    page.drawText(line, {
      x: leftX - sansBold.widthOfTextAtSize(line, teacherBlock.size) / 2,
      y: teacherY,
      size: teacherBlock.size,
      font: sansBold,
      color: ink,
    })
    teacherY -= teacherBlock.size + 4
  }

  const dateLabel = 'TANGGAL TERBIT'
  const dateValue = formatDateId(certificate.issued_at)
  page.drawText(dateLabel, {
    x: rightX - sansBold.widthOfTextAtSize(dateLabel, 8.5) / 2,
    y: columnY,
    size: 8.5,
    font: sansBold,
    color: muted,
  })
  const dateBlock = fittedLines(dateValue, sansBold, 12.5, 9, 230, 2)
  let dateY = columnY - 19
  for (const line of dateBlock.lines) {
    page.drawText(line, {
      x: rightX - sansBold.widthOfTextAtSize(line, dateBlock.size) / 2,
      y: dateY,
      size: dateBlock.size,
      font: sansBold,
      color: ink,
    })
    dateY -= dateBlock.size + 4
  }

  page.drawLine({
    start: { x: 82, y: 108 },
    end: { x: width - 82, y: 108 },
    thickness: 0.6,
    color: rgb(0.82, 0.79, 0.72),
  })
  drawCentered(
    page,
    `Nomor Sertifikat: ${certificate.certificate_number}`,
    sansBold,
    10,
    navy,
    86,
    width,
  )
  drawCentered(
    page,
    'Diterbitkan secara digital oleh Studiva',
    sans,
    8.5,
    muted,
    68,
    width,
  )

  return pdf.save()
}

async function loadCertificateDetails(
  admin: SupabaseClient,
  certificate: CertificateRow,
): Promise<CertificateDetails | null> {
  const { data: course, error: courseError } = await admin
    .from('courses')
    .select('id, title, teacher_id')
    .eq('id', certificate.course_id)
    .maybeSingle()
  if (courseError) throw new Error('course_lookup_failed')
  if (!course) return null

  const [
    { data: student, error: studentError },
    { data: teacherProfile, error: teacherProfileError },
    { data: teacherAccount, error: teacherAccountError },
  ] = await Promise.all([
    admin
      .from('profiles')
      .select('full_name')
      .eq('id', certificate.user_id)
      .maybeSingle(),
    admin
      .from('teacher_profiles')
      .select('display_name')
      .eq('user_id', course.teacher_id)
      .maybeSingle(),
    admin
      .from('profiles')
      .select('full_name')
      .eq('id', course.teacher_id)
      .maybeSingle(),
  ])
  if (studentError || teacherProfileError || teacherAccountError) {
    throw new Error('profile_lookup_failed')
  }

  return {
    certificate,
    studentName: cleanText(student?.full_name, 'Siswa Studiva'),
    courseTitle: cleanText(course.title, 'Kursus Studiva'),
    teacherName: cleanText(
      teacherProfile?.display_name ?? teacherAccount?.full_name,
      'Guru Studiva',
    ),
  }
}

async function ensureCertificateFile(
  admin: SupabaseClient,
  details: CertificateDetails,
): Promise<string> {
  if (details.certificate.file_path) return details.certificate.file_path

  const filePath = `${details.certificate.user_id}/${details.certificate.course_id}.pdf`
  const pdfBytes = await buildCertificatePdf(details)
  const { error: uploadError } = await admin.storage
    .from(CERTIFICATE_BUCKET)
    .upload(filePath, pdfBytes, {
      contentType: 'application/pdf',
      cacheControl: '3600',
      upsert: true,
    })
  if (uploadError) throw new Error('certificate_upload_failed')

  const { data: updated, error: updateError } = await admin
    .from('certificates')
    .update({ file_path: filePath })
    .eq('id', details.certificate.id)
    .eq('user_id', details.certificate.user_id)
    .select('file_path')
    .maybeSingle()
  if (updateError || !updated?.file_path) {
    throw new Error('certificate_update_failed')
  }

  details.certificate.file_path = updated.file_path
  return updated.file_path
}

async function signedDownloadUrl(
  admin: SupabaseClient,
  details: CertificateDetails,
): Promise<{ url: string; expires_in: number }> {
  const filePath = await ensureCertificateFile(admin, details)
  const { data: signed, error: signError } = await admin.storage
    .from(CERTIFICATE_BUCKET)
    .createSignedUrl(filePath, SIGNED_URL_TTL_SECONDS, {
      download: `Sertifikat-${details.certificate.certificate_number}.pdf`,
    })
  if (signError || !signed?.signedUrl) {
    throw new Error('certificate_sign_failed')
  }
  return { url: signed.signedUrl, expires_in: SIGNED_URL_TTL_SECONDS }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed', message: 'Metode tidak didukung.' }, 405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) {
    return json(
      { error: 'server_not_configured', message: 'Layanan sertifikat belum dikonfigurasi.' },
      500,
    )
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : ''
  if (!token) {
    return json({ error: 'unauthorized', message: 'Silakan masuk terlebih dahulu.' }, 401)
  }

  let body: { action?: unknown; course_id?: unknown; certificate_id?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_body', message: 'Permintaan tidak valid.' }, 400)
  }
  const action = typeof body?.action === 'string' ? body.action.trim() : ''
  if (action !== 'issue' && action !== 'download') {
    return json({ error: 'invalid_action', message: 'Aksi tidak valid.' }, 400)
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user) {
    return json(
      { error: 'unauthorized', message: 'Sesi tidak valid. Silakan masuk kembali.' },
      401,
    )
  }
  const userId = userData.user.id

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', userId)
    .maybeSingle()
  if (profileError) {
    console.error('issue-certificate profile error', profileError.message)
    return json({ error: 'server_error', message: 'Gagal memuat akun.' }, 500)
  }
  if (!profile || profile.role !== 'student' || !profile.is_active) {
    return json({ error: 'forbidden', message: 'Akses ditolak.' }, 403)
  }

  try {
    if (action === 'issue') {
      const courseId =
        typeof body.course_id === 'string' ? body.course_id.trim() : ''
      if (!UUID_RE.test(courseId)) {
        return json({ error: 'invalid_course', message: 'Kursus tidak valid.' }, 400)
      }

      const { data: certificateId, error: issueError } = await admin.rpc(
        'issue_certificate',
        { p_user_id: userId, p_course_id: courseId },
      )
      if (issueError) {
        if (issueError.code === 'P0001') {
          const message = issueError.message ?? ''
          if (message.includes('belum selesai')) {
            return json(
              {
                error: 'not_eligible',
                message:
                  'Kursus belum selesai. Selesaikan seluruh pelajaran wajib dan kuis modul terlebih dahulu.',
              },
              400,
            )
          }
          return json({ error: 'forbidden', message: 'Akses ditolak.' }, 403)
        }
        if (issueError.code === '23503') {
          return json({ error: 'not_found', message: 'Kursus tidak ditemukan.' }, 404)
        }
        console.error('issue-certificate rpc error', issueError.message)
        return json({ error: 'server_error', message: 'Gagal menerbitkan sertifikat.' }, 500)
      }
      if (typeof certificateId !== 'string' || !UUID_RE.test(certificateId)) {
        return json({ error: 'server_error', message: 'Gagal menerbitkan sertifikat.' }, 500)
      }

      const { data: certificate, error: certificateError } = await admin
        .from('certificates')
        .select('id, user_id, course_id, certificate_number, issued_at, file_path, revoked_at')
        .eq('id', certificateId)
        .eq('user_id', userId)
        .maybeSingle()
      if (certificateError) throw new Error('certificate_lookup_failed')
      if (!certificate) {
        return json({ error: 'not_found', message: 'Sertifikat tidak ditemukan.' }, 404)
      }
      if (certificate.revoked_at) {
        return json({ error: 'revoked', message: 'Sertifikat tidak dapat diterbitkan.' }, 403)
      }

      const details = await loadCertificateDetails(admin, certificate as CertificateRow)
      if (!details) {
        return json({ error: 'not_found', message: 'Kursus tidak ditemukan.' }, 404)
      }
      const signed = await signedDownloadUrl(admin, details)
      return json({
        certificate_id: details.certificate.id,
        certificate_number: details.certificate.certificate_number,
        issued_at: details.certificate.issued_at,
        ...signed,
      })
    }

    const certificateId =
      typeof body.certificate_id === 'string' ? body.certificate_id.trim() : ''
    if (!UUID_RE.test(certificateId)) {
      return json({ error: 'invalid_certificate', message: 'Sertifikat tidak valid.' }, 400)
    }

    const { data: certificate, error: certificateError } = await admin
      .from('certificates')
      .select('id, user_id, course_id, certificate_number, issued_at, file_path, revoked_at')
      .eq('id', certificateId)
      .eq('user_id', userId)
      .is('revoked_at', null)
      .maybeSingle()
    if (certificateError) throw new Error('certificate_lookup_failed')
    if (!certificate) {
      return json({ error: 'not_found', message: 'Sertifikat tidak ditemukan.' }, 404)
    }

    const details = await loadCertificateDetails(admin, certificate as CertificateRow)
    if (!details) {
      return json({ error: 'not_found', message: 'Sertifikat tidak ditemukan.' }, 404)
    }
    const signed = await signedDownloadUrl(admin, details)
    return json({
      certificate_id: details.certificate.id,
      certificate_number: details.certificate.certificate_number,
      ...signed,
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'unknown_error'
    console.error('issue-certificate error', reason)
    return json({ error: 'server_error', message: 'Layanan sertifikat gagal memproses permintaan.' }, 500)
  }
})
