// The agency's note minimum for screens (Scheduling settings › Notes, B18).
// Members read their org's settings row; until it loads, the default shows.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_NOTE_MIN_WORDS, loadNoteMinWords } from "@/lib/note-minimum";
import { useCurrentOrg } from "./use-org";

export function useNoteMinWords(): number {
  const orgId = useCurrentOrg().data?.organization_id;
  const q = useQuery({
    enabled: !!orgId,
    queryKey: ["note-min-words", orgId],
    queryFn: () => loadNoteMinWords(supabase, orgId!),
    staleTime: 60_000,
  });
  return q.data ?? DEFAULT_NOTE_MIN_WORDS;
}
