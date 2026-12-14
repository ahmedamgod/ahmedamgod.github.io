-- =====================================================================
-- Migration 14: how a shop's products are shown to customers
-- ('grid' = picture cards, 'list' = rows). Chosen by the merchant.
-- =====================================================================
alter table public.shops add column if not exists product_layout text not null default 'grid';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'shops_product_layout_check') then
    alter table public.shops add constraint shops_product_layout_check check (product_layout in ('grid', 'list'));
  end if;
end $$;
