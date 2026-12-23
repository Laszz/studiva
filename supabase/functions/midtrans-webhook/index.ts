import { createClient } from 'jsr:@supabase/supabase-js@2'

const encoder = new TextEncoder()

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

async function sha512Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-512', encoder.encode(value))
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false
  let diff = 0
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i)
  }
  return diff === 0
}

function mapStatus(
  transactionStatus: string,
  fraudStatus: string,
): 'paid' | 'pending' | 'failed' | 'expired' | null {
  if (transactionStatus === 'capture') {
    if (fraudStatus === 'deny') return 'failed'
    if (fraudStatus === 'accept') return 'paid'
    return 'pending'
  }
  if (transactionStatus === 'settlement') return 'paid'
  if (transactionStatus === 'pending') return 'pending'
  if (
    transactionStatus === 'deny' ||
    transactionStatus === 'cancel' ||
    transactionStatus === 'failure'
  ) {
    return 'failed'
  }
  if (transactionStatus === 'expire') return 'expired'
  return null
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const serverKey = Deno.env.get('MIDTRANS_SERVER_KEY')
  if (!supabaseUrl || !serviceKey || !serverKey) {
    return json({ error: 'server_not_configured' }, 500)
  }

  const rawBody = await req.text()
  let payload: Record<string, unknown>
  try {
    const parsed = JSON.parse(rawBody)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
    payload = parsed
  } catch {
    return json({ error: 'invalid_payload' }, 400)
  }

  const orderId = typeof payload.order_id === 'string' ? payload.order_id : ''
  const statusCode =
    typeof payload.status_code === 'string' ? payload.status_code : ''
  const grossAmount =
    typeof payload.gross_amount === 'string' ? payload.gross_amount : ''
  const signature =
    typeof payload.signature_key === 'string'
      ? payload.signature_key.toLowerCase()
      : ''
  const transactionStatus =
    typeof payload.transaction_status === 'string'
      ? payload.transaction_status
      : ''
  const fraudStatus =
    typeof payload.fraud_status === 'string' ? payload.fraud_status : ''
  const currency = typeof payload.currency === 'string' ? payload.currency : ''
  const transactionId =
    typeof payload.transaction_id === 'string' ? payload.transaction_id : ''

  if (
    !orderId ||
    !statusCode ||
    !grossAmount ||
    !signature ||
    !transactionStatus ||
    !currency
  ) {
    return json({ error: 'invalid_payload' }, 400)
  }

  const expectedSignature = await sha512Hex(
    `${orderId}${statusCode}${grossAmount}${serverKey}`,
  )
  if (!safeEqual(signature, expectedSignature)) {
    return json({ error: 'invalid_signature' }, 401)
  }

  const paymentStatus = mapStatus(transactionStatus, fraudStatus)
  if (!paymentStatus) {
    return json({ error: 'unsupported_status' }, 400)
  }

  if (!/^\d+(\.\d+)?$/.test(grossAmount)) {
    return json({ error: 'invalid_amount' }, 400)
  }
  const amount = Number(grossAmount)
  if (!Number.isSafeInteger(amount) || amount < 0) {
    return json({ error: 'invalid_amount' }, 400)
  }

  const eventKey = [
    orderId,
    transactionId,
    transactionStatus,
    fraudStatus,
    statusCode,
    grossAmount,
  ].join(':')
  const payloadReference = await sha256Hex(rawBody)

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data, error } = await admin.rpc('process_midtrans_notification', {
    p_event_key: eventKey,
    p_payload_reference: payloadReference,
    p_external_id: orderId,
    p_provider_status: fraudStatus
      ? `${transactionStatus}:${fraudStatus}`
      : transactionStatus,
    p_payment_status: paymentStatus,
    p_amount: amount,
    p_currency: currency,
  })

  if (error) {
    const message = error.message ?? 'Gagal memproses notifikasi.'
    console.error('midtrans-webhook rpc error', message)
    if (/tidak ditemukan/i.test(message)) {
      return json({ error: 'not_found', message }, 404)
    }
    if (/tidak cocok|tidak didukung|bukan untuk order|tidak konsisten/i.test(message)) {
      return json({ error: 'invalid_notification', message }, 400)
    }
    return json({ error: 'processing_failed', message: 'Gagal memproses notifikasi.' }, 500)
  }

  const result = (data ?? {}) as { access_granted?: boolean; order_id?: string }

  if (result.access_granted === true && typeof result.order_id === 'string') {
    const resendKey = Deno.env.get('RESEND_API_KEY')
    const emailFrom = Deno.env.get('EMAIL_FROM')

    if (resendKey && emailFrom) {
      try {
        const { data: order } = await admin
          .from('orders')
          .select('user_id, amount, paid_at, courses(title)')
          .eq('id', result.order_id)
          .maybeSingle()
        const courseValue = order?.courses as
          | { title?: string }
          | { title?: string }[]
          | null
          | undefined
        const course = Array.isArray(courseValue) ? courseValue[0] : courseValue

        if (order?.user_id) {
          const { data: userData, error: userError } =
            await admin.auth.admin.getUserById(order.user_id)
          const email = userData.user?.email

          if (!userError && email) {
            const courseTitle = String(course?.title ?? 'Kursus Studiva')
            const amount = new Intl.NumberFormat('id-ID', {
              style: 'currency',
              currency: 'IDR',
              maximumFractionDigits: 0,
            }).format(Number(order.amount ?? 0))
            const paidAt = order.paid_at
              ? new Intl.DateTimeFormat('id-ID', {
                  dateStyle: 'long',
                  timeStyle: 'short',
                }).format(new Date(order.paid_at))
              : ''

            const emailResponse = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${resendKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from: emailFrom,
                to: [email],
                subject: `Konfirmasi pembayaran kursus ${courseTitle}`,
                text: `Pembayaran kursus ${courseTitle} sebesar ${amount} berhasil. Akses kursus sudah aktif.${
                  paidAt ? ` Dibayar ${paidAt}.` : ''
                }`,
              }),
            })

            if (!emailResponse.ok) {
              console.error(
                'midtrans-webhook email error',
                emailResponse.status,
                (await emailResponse.text()).slice(0, 300),
              )
            }
          }
        }
      } catch (emailError) {
        console.error('midtrans-webhook email failed', String(emailError))
      }
    }
  }

  return json({ ok: true, ...(data ?? {}) })
})
