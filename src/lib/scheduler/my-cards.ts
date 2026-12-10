// My cards on My Schedule › Me (B13): each of the team member's own Evidence
// items with its expiry, worst first. Pure. The items and files come from
// Evidence (evidence_items / evidence_files, the owner); nothing is copied.
// Upload opens My evidence (/dashboard/my-evidence). Used by
// components/scheduler/phone/my-cards.tsx through myCards (me.functions.ts).
import { fmtDay } from "./auth-outlook.ts";
import { CARD_SOON_DAYS } from "./needs-cards.ts";
import { daysBetween } from "./time.ts";

export type CardItem = {
  id: string;
  title: string;
  evidence_type: string;
  expires_on: string | null;
  next_due_on: string | null;
  opted_out_at: string | null;
};
export type CardFile = {
  item_id: string;
  review_status: string | null;
  uploaded_at: string | null;
  attested_at: string | null;
};

export type MyCard = {
  id: string;
  title: string;
  line: string;
  tone: "ok" | "warn" | "crit" | "na";
  /** Show Upload (missing, expired, sent back or expiring soon). */
  upload: boolean;
};

const RANK = { crit: 0, warn: 1, na: 2, ok: 3 } as const;

function latest(files: readonly CardFile[], itemId: string): CardFile | null {
  let best: CardFile | null = null;
  for (const f of files) {
    if (f.item_id !== itemId) continue;
    const at = f.uploaded_at ?? f.attested_at ?? "";
    if (!best || at > (best.uploaded_at ?? best.attested_at ?? "")) best = f;
  }
  return best;
}

export function myCards(
  items: readonly CardItem[],
  files: readonly CardFile[],
  today: string,
): MyCard[] {
  const out: MyCard[] = [];
  for (const i of items) {
    if (i.opted_out_at) continue;
    const f = latest(files, i.id);
    const review = f ? (f.review_status ?? "accepted") : null;
    const due = i.expires_on ?? i.next_due_on;
    const card = (line: string, tone: MyCard["tone"], upload: boolean) =>
      out.push({ id: i.id, title: i.title, line, tone, upload });
    if (review === "pending") card("Sent · waiting for review", "na", false);
    else if (review === "sent_back") card("Sent back · upload it again", "crit", true);
    else if (!f) card("Not on file", "crit", true);
    else if (!due) card("No expiry", "ok", false);
    else if (due < today) card(`Expired ${fmtDay(due)}`, "crit", true);
    else {
      const days = daysBetween(today, due);
      const soon = days <= CARD_SOON_DAYS;
      card(
        `Expires ${fmtDay(due)}${soon ? ` · ${days} day${days === 1 ? "" : "s"}` : ""}`,
        soon ? "warn" : "ok",
        soon,
      );
    }
  }
  return out.sort((a, b) => RANK[a.tone] - RANK[b.tone] || a.title.localeCompare(b.title));
}
