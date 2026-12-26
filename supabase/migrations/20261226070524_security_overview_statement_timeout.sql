-- Bound security dashboard RPC execution so a stressed database cannot leave the admin UI waiting indefinitely.
ALTER FUNCTION public.get_store_security_overview(integer)
  SET statement_timeout TO '8s';
