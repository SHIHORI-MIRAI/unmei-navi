begin;
-- Apply only after seminar-trial.sql and only to the seminar database.
create or replace function public.unmei_register_seminar_line_invite(p_hash text, p_redeem_before timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_redeem_before is null or p_redeem_before <= clock_timestamp() then
    return false;
  end if;
  insert into unmei_seminar_private.invites (code_hash, redeem_before)
  values (p_hash, p_redeem_before)
  on conflict (code_hash) do nothing;
  return true;
end;
$$;
revoke all on function public.unmei_register_seminar_line_invite(text, timestamptz) from public, anon, authenticated;
grant execute on function public.unmei_register_seminar_line_invite(text, timestamptz) to service_role;
commit;
