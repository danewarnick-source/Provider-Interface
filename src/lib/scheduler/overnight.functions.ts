// "Stayed here overnight" on its own (Q3): agency staff covering a host home
// while the host is away confirm the night from their home shift. The host
// confirms it with the daily note (hhs.functions.ts, saveDailyRecord). Rules
// and writes: overnight.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireOrgMembership } from "@/integrations/supabase/require-org";
import { markOvernight, requireOvernightConfirmer } from "@/lib/scheduler/overnight.server";
import { dayKey } from "@/lib/scheduler/time";

const Input = z.object({
  organizationId: z.string().uuid(),
  clientId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const confirmOvernight = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof Input>) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) throw new Error("Sign in again to confirm the overnight.");
    await requireOrgMembership(supabase, userId, data.organizationId, "staff");
    if (data.date > dayKey(new Date())) throw new Error("That night hasn't happened yet.");
    const admin = (await import("@/integrations/supabase/client.server")).supabaseAdmin;
    const ask = { orgId: data.organizationId, clientId: data.clientId, date: data.date, userId };
    await requireOvernightConfirmer(admin, ask);
    await markOvernight(admin, ask);
    return { ok: true };
  });
