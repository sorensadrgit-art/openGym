-- What accounts-fingerprint-readonly.sql leaves out since the updates of 2026-12-24: two billing tables and
-- three subscription columns. Run it on production and on the restored copy. Both answers must be the same.
-- While the paid plan is off every count is 0. It shows counts and one hash, no name or id. Writes nothing.
select jsonb_build_object(
  'operations', (select count(*) from public.billing_operations),
  'deletionIntents', (select count(*) from public.billing_deletion_intents),
  'subscriptions', (select count(*) from public.subscriptions where paid_through is not null or cancel_at is not null or payment_pending),
  'hash', md5(concat_ws('|',
    (select string_agg(to_jsonb(x)::text, ',' order by to_jsonb(x)::text) from public.billing_operations x),
    (select string_agg(to_jsonb(x)::text, ',' order by to_jsonb(x)::text) from public.billing_deletion_intents x),
    (select string_agg(to_jsonb(x)::text, ',' order by to_jsonb(x)::text) from public.subscriptions x)))
) as billing_rows;
