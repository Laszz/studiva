-- T37 — nilai status refund untuk order, langganan, dan pembayaran.
alter type public.order_status add value if not exists 'refund_pending';
alter type public.order_status add value if not exists 'refunded';
alter type public.subscription_status add value if not exists 'refund_pending';
alter type public.subscription_status add value if not exists 'refunded';
alter type public.payment_status add value if not exists 'refunded';

create type public.refund_status as enum ('refund_pending', 'refunded');
