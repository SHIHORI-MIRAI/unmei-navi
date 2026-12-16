begin;
create schema if not exists unmei_seminar_private;
revoke all on schema unmei_seminar_private from public, anon, authenticated;

create table if not exists unmei_seminar_private.invites (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  redeem_before timestamptz not null,
  started_at_ms bigint
);
alter table unmei_seminar_private.invites enable row level security;
revoke all on unmei_seminar_private.invites from public, anon, authenticated, service_role;

create or replace function public.unmei_claim_seminar_trial(p_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  invite unmei_seminar_private.invites%rowtype;
  at_now timestamptz;
  now_ms bigint;
  expiry_ms bigint;
begin
  select * into invite from unmei_seminar_private.invites
    where code_hash = p_hash for update;
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  at_now := clock_timestamp();
  now_ms := floor(extract(epoch from at_now) * 1000)::bigint;
  if invite.started_at_ms is null then
    if at_now >= invite.redeem_before then return jsonb_build_object('status', 'closed'); end if;
    update unmei_seminar_private.invites set started_at_ms = now_ms where code_hash = p_hash;
    invite.started_at_ms := now_ms;
  end if;
  expiry_ms := invite.started_at_ms + 432000000;
  if now_ms >= expiry_ms then return jsonb_build_object('status', 'expired'); end if;
  return jsonb_build_object('status', 'active', 'expires_at_ms', expiry_ms);
end;
$$;
revoke all on function public.unmei_claim_seminar_trial(text) from public, anon, authenticated;
grant execute on function public.unmei_claim_seminar_trial(text) to service_role;
commit;
