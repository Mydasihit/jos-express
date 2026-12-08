
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.bump_trip_seats() from public, anon, authenticated;
revoke execute on function public.log_waybill_event() from public, anon, authenticated;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;
