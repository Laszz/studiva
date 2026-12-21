-- T24 — status langganan pending untuk pembelian sebelum verifikasi pembayaran.
-- Nilai enum ditambahkan di migration terpisah agar dapat dipakai migration berikutnya.
alter type public.subscription_status add value if not exists 'pending' before 'active';
