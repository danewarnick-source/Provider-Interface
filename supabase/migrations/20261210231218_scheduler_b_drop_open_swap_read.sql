-- PHASE B — apply only after B13 (give-aways replace "Anyone" open swaps) is on main
-- Staff no longer read swap requests addressed to nobody: give-aways go to the
-- lead first, and the split part becomes an ordinary open shift.
DROP POLICY IF EXISTS "staff read open swaps" ON public.shift_swap_requests;
