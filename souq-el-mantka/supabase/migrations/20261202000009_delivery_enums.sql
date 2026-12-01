-- =====================================================================
-- Migration 9: new enum values for platform delivery (kept in their own
-- migration: a new enum value cannot be used in the transaction that adds it).
-- =====================================================================
alter type public.app_role add value if not exists 'courier';
alter type public.order_status add value if not exists 'AWAITING_PAYMENT' before 'PENDING';
