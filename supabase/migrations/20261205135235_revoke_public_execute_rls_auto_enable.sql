-- Prevent browser-facing roles from invoking the SECURITY DEFINER event-trigger function.
-- The ensure_rls event trigger continues to execute this function as its owner.
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
