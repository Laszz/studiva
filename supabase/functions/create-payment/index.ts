// Stub T0 — implementasi transaksi Midtrans menyusul.
import { corsHeaders } from '../_shared/cors.ts'

Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  return new Response(
    JSON.stringify({ error: 'not_implemented', function: 'create-payment' }),
    { status: 501, headers: { ...corsHeaders, 'content-type': 'application/json' } },
  )
})
