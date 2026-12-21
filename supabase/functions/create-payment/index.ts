import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

const SNAP_URL = 'https://app.sandbox.midtrans.com/snap/v1/transactions'
const ORDER_TTL_MS = 24 * 60 * 60 * 1000
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  })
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
  const serverKey = Deno.env.get('MIDTRANS_SERVER_KEY')
  if (!supabaseUrl || !serviceKey || !serverKey) {
    return json(
      { error: 'server_not_configured', message: 'Pembayaran belum dikonfigurasi.' },
      500,
    )
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : ''
  if (!token) {
    return json(
      { error: 'unauthorized', message: 'Silakan masuk terlebih dahulu.' },
      401,
    )
  }

  let body: { course_id?: unknown; plan_id?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_body', message: 'Permintaan tidak valid.' }, 400)
  }

  const courseId =
    typeof body?.course_id === 'string' ? body.course_id.trim() : ''
  const planId = typeof body?.plan_id === 'string' ? body.plan_id.trim() : ''
  if ((courseId && planId) || (!courseId && !planId)) {
    return json(
      { error: 'invalid_request', message: 'Pilih kursus atau paket langganan.' },
      400,
    )
  }
  if (courseId && !UUID_RE.test(courseId)) {
    return json({ error: 'invalid_course', message: 'Kursus tidak valid.' }, 400)
  }
  if (planId && !UUID_RE.test(planId)) {
    return json({ error: 'invalid_plan', message: 'Paket tidak valid.' }, 400)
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
    .select('id, full_name, role, is_active')
    .eq('id', userId)
    .maybeSingle()
  if (profileError) {
    console.error('create-payment profile error', profileError.message)
    return json({ error: 'server_error', message: 'Gagal memuat akun.' }, 500)
  }
  if (!profile || !profile.is_active) {
    return json(
      { error: 'account_inactive', message: 'Akun tidak aktif.' },
      403,
    )
  }
  if (profile.role !== 'student') {
    return json(
      { error: 'student_only', message: 'Pembelian hanya untuk akun siswa.' },
      403,
    )
  }

  if (planId) {
    const { data: plan, error: planError } = await admin
      .from('plans')
      .select('id, name, price, duration_days, is_active')
      .eq('id', planId)
      .maybeSingle()
    if (planError) {
      console.error('create-payment plan error', planError.message)
      return json({ error: 'server_error', message: 'Gagal memuat paket.' }, 500)
    }
    if (!plan || !plan.is_active) {
      return json(
        { error: 'plan_not_available', message: 'Paket tidak tersedia untuk dibeli.' },
        404,
      )
    }
    if (!Number.isInteger(plan.price) || plan.price <= 0) {
      return json({ error: 'invalid_price', message: 'Harga paket tidak valid.' }, 400)
    }
    if (!Number.isInteger(plan.duration_days) || plan.duration_days <= 0) {
      return json({ error: 'invalid_duration', message: 'Durasi paket tidak valid.' }, 400)
    }

    const startedAt = new Date()
    const expiresAt = new Date(
      startedAt.getTime() + plan.duration_days * 24 * 60 * 60 * 1000,
    )
    const { data: subscription, error: subscriptionError } = await admin
      .from('subscriptions')
      .insert({
        user_id: userId,
        plan_id: plan.id,
        status: 'pending',
        started_at: startedAt.toISOString(),
        expires_at: expiresAt.toISOString(),
      })
      .select('id')
      .single()
    if (subscriptionError || !subscription) {
      console.error(
        'create-payment subscription insert error',
        subscriptionError?.message,
      )
      return json({ error: 'server_error', message: 'Gagal membuat langganan.' }, 500)
    }

    const externalId = `SUB-${subscription.id.replace(/-/g, '')}-${crypto.randomUUID().slice(0, 6)}`
    const { data: payment, error: paymentError } = await admin
      .from('payments')
      .insert({
        user_id: userId,
        subscription_id: subscription.id,
        provider: 'midtrans',
        external_id: externalId,
        amount: plan.price,
        currency: 'IDR',
        status: 'pending',
      })
      .select('id')
      .single()
    if (paymentError || !payment) {
      console.error('create-payment subscription payment error', paymentError?.message)
      await admin
        .from('subscriptions')
        .update({ status: 'cancelled' })
        .eq('id', subscription.id)
        .eq('status', 'pending')
      return json({ error: 'server_error', message: 'Gagal membuat pembayaran.' }, 500)
    }

    const origin = req.headers.get('origin') ?? 'http://localhost:5173'
    const snapPayload = {
      transaction_details: {
        order_id: externalId,
        gross_amount: plan.price,
      },
      item_details: [
        {
          id: plan.id,
          price: plan.price,
          quantity: 1,
          name: `Langganan ${String(plan.name ?? 'Studiva')}`.slice(0, 50),
        },
      ],
      customer_details: {
        first_name: String(profile.full_name ?? 'Siswa').slice(0, 50),
        email: userData.user.email ?? undefined,
      },
      callbacks: {
        finish: `${origin}/pembayaran/${subscription.id}`,
      },
    }

    let snapResponse: Response
    try {
      snapResponse = await fetch(SNAP_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Basic ${btoa(`${serverKey}:`)}`,
        },
        body: JSON.stringify(snapPayload),
      })
    } catch (error) {
      console.error('create-payment subscription snap network error', String(error))
      await admin
        .from('payments')
        .update({ status: 'failed', updated_at: new Date().toISOString() })
        .eq('id', payment.id)
        .eq('status', 'pending')
      await admin
        .from('subscriptions')
        .update({ status: 'cancelled' })
        .eq('id', subscription.id)
        .eq('status', 'pending')
      return json(
        { error: 'payment_gateway_error', message: 'Gagal menghubungi layanan pembayaran.' },
        502,
      )
    }

    const snapText = await snapResponse.text()
    let snapData: { redirect_url?: string; token?: string } | null = null
    try {
      snapData = JSON.parse(snapText)
    } catch {
      snapData = null
    }

    if (!snapResponse.ok || !snapData?.redirect_url) {
      console.error(
        'create-payment subscription snap error',
        snapResponse.status,
        snapText.slice(0, 500),
      )
      await admin
        .from('payments')
        .update({ status: 'failed', updated_at: new Date().toISOString() })
        .eq('id', payment.id)
        .eq('status', 'pending')
      await admin
        .from('subscriptions')
        .update({ status: 'cancelled' })
        .eq('id', subscription.id)
        .eq('status', 'pending')
      return json(
        {
          error: 'payment_gateway_error',
          message: 'Gagal membuat transaksi pembayaran. Coba lagi.',
        },
        502,
      )
    }

    return json({
      subscription_id: subscription.id,
      payment_id: payment.id,
      redirect_url: snapData.redirect_url,
      token: snapData.token ?? null,
    })
  }

  const { data: course, error: courseError } = await admin
    .from('courses')
    .select('id, title, access_type, price, status')
    .eq('id', courseId)
    .maybeSingle()
  if (courseError) {
    console.error('create-payment course error', courseError.message)
    return json({ error: 'server_error', message: 'Gagal memuat kursus.' }, 500)
  }
  if (!course || course.status !== 'published') {
    return json(
      { error: 'course_not_available', message: 'Kursus tidak tersedia untuk dibeli.' },
      404,
    )
  }
  if (course.access_type !== 'lifetime') {
    return json(
      {
        error: 'subscription_course',
        message: 'Kursus ini hanya tersedia melalui paket langganan.',
      },
      400,
    )
  }
  if (!Number.isInteger(course.price) || course.price <= 0) {
    return json({ error: 'invalid_price', message: 'Harga kursus tidak valid.' }, 400)
  }

  const { data: existingAccess, error: accessError } = await admin
    .from('enrollments')
    .select('access_source')
    .eq('user_id', userId)
    .eq('course_id', course.id)
    .is('revoked_at', null)
    .maybeSingle()
  if (accessError) {
    console.error('create-payment access error', accessError.message)
    return json({ error: 'server_error', message: 'Gagal memeriksa akses.' }, 500)
  }
  if (existingAccess?.access_source === 'lifetime') {
    return json(
      { error: 'already_owned', message: 'Kamu sudah memiliki akses kursus ini.' },
      409,
    )
  }

  let order: {
    id: string
    amount: number
    currency: string
  } | null = null

  const { data: pendingOrder, error: pendingError } = await admin
    .from('orders')
    .select('id, amount, currency, expires_at')
    .eq('user_id', userId)
    .eq('course_id', course.id)
    .eq('status', 'pending')
    .maybeSingle()
  if (pendingError) {
    console.error('create-payment order lookup error', pendingError.message)
    return json({ error: 'server_error', message: 'Gagal memuat pesanan.' }, 500)
  }

  if (pendingOrder) {
    const expired =
      !pendingOrder.expires_at ||
      new Date(pendingOrder.expires_at).getTime() <= Date.now()
    if (expired) {
      const { error: expireError } = await admin
        .from('orders')
        .update({ status: 'expired', updated_at: new Date().toISOString() })
        .eq('id', pendingOrder.id)
        .eq('status', 'pending')
      if (expireError) {
        console.error('create-payment expire error', expireError.message)
        return json({ error: 'server_error', message: 'Gagal memperbarui pesanan.' }, 500)
      }
      await admin
        .from('payments')
        .update({ status: 'expired', updated_at: new Date().toISOString() })
        .eq('order_id', pendingOrder.id)
        .eq('status', 'pending')
    } else {
      order = pendingOrder
    }
  }

  if (!order) {
    const expiresAt = new Date(Date.now() + ORDER_TTL_MS).toISOString()
    const { data: inserted, error: insertError } = await admin
      .from('orders')
      .insert({
        user_id: userId,
        course_id: course.id,
        amount: course.price,
        currency: 'IDR',
        status: 'pending',
        expires_at: expiresAt,
      })
      .select('id, amount, currency')
      .single()

    if (insertError) {
      if (insertError.code === '23505') {
        const { data: raced, error: raceError } = await admin
          .from('orders')
          .select('id, amount, currency')
          .eq('user_id', userId)
          .eq('course_id', course.id)
          .eq('status', 'pending')
          .maybeSingle()
        if (raceError || !raced) {
          return json({ error: 'server_error', message: 'Gagal membuat pesanan.' }, 500)
        }
        order = raced
      } else {
        console.error('create-payment order insert error', insertError.message)
        return json({ error: 'server_error', message: 'Gagal membuat pesanan.' }, 500)
      }
    } else {
      order = inserted
    }
  }

  const externalId = `STV-${order.id.replace(/-/g, '')}-${crypto.randomUUID().slice(0, 6)}`
  const { data: payment, error: paymentError } = await admin
    .from('payments')
    .insert({
      user_id: userId,
      order_id: order.id,
      provider: 'midtrans',
      external_id: externalId,
      amount: order.amount,
      currency: order.currency,
      status: 'pending',
    })
    .select('id')
    .single()
  if (paymentError || !payment) {
    console.error('create-payment payment insert error', paymentError?.message)
    return json({ error: 'server_error', message: 'Gagal membuat pembayaran.' }, 500)
  }

  const origin = req.headers.get('origin') ?? 'http://localhost:5173'
  const snapPayload = {
    transaction_details: {
      order_id: externalId,
      gross_amount: order.amount,
    },
    item_details: [
      {
        id: course.id,
        price: order.amount,
        quantity: 1,
        name: String(course.title ?? 'Kursus').slice(0, 50),
      },
    ],
    customer_details: {
      first_name: String(profile.full_name ?? 'Siswa').slice(0, 50),
      email: userData.user.email ?? undefined,
    },
    callbacks: {
      finish: `${origin}/pembayaran/${order.id}`,
    },
  }

  let snapResponse: Response
  try {
    snapResponse = await fetch(SNAP_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Basic ${btoa(`${serverKey}:`)}`,
      },
      body: JSON.stringify(snapPayload),
    })
  } catch (error) {
    console.error('create-payment snap network error', String(error))
    await admin
      .from('payments')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', payment.id)
      .eq('status', 'pending')
    return json(
      { error: 'payment_gateway_error', message: 'Gagal menghubungi layanan pembayaran.' },
      502,
    )
  }

  const snapText = await snapResponse.text()
  let snapData: { redirect_url?: string; token?: string } | null = null
  try {
    snapData = JSON.parse(snapText)
  } catch {
    snapData = null
  }

  if (!snapResponse.ok || !snapData?.redirect_url) {
    console.error(
      'create-payment snap error',
      snapResponse.status,
      snapText.slice(0, 500),
    )
    await admin
      .from('payments')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', payment.id)
      .eq('status', 'pending')
    return json(
      {
        error: 'payment_gateway_error',
        message: 'Gagal membuat transaksi pembayaran. Coba lagi.',
      },
      502,
    )
  }

  return json({
    order_id: order.id,
    payment_id: payment.id,
    redirect_url: snapData.redirect_url,
    token: snapData.token ?? null,
  })
})
