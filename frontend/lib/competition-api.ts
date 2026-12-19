import { profileRequest } from "./profile-api";

export type CompetitionStatus = "upcoming" | "active" | "completed" | "cancelled";
export interface Competition {
  id: string;
  name: string;
  rules: string;
  status: CompetitionStatus;
  starts_at: string;
  ends_at: string;
  started_at: string | null;
  finished_at: string | null;
  cancelled_at: string | null;
}

export interface CompetitionDraft {
  name: string;
  rules: string;
  startsAt: string;
  endsAt: string;
}

export interface CompetitionDetails {
  competition: Competition;
  rankings: { name: string; rank: number | null; returnPct: string | null; status: string; isMe: boolean }[];
  participants: { id: string; name: string; baseline: string | null; baselineAt: string | null;
    eligible: boolean; eligibleAtStart: boolean | null; finalStatus: string | null }[] | null;
  audit: { id: number; action: string; reason: string | null; actor_id: string; occurred_at: string }[] | null;
  valuedAt: string | null;
  eligible: boolean;
  registrationOpen: boolean;
  joined: boolean;
}

function base(admin: boolean) {
  return admin ? "/admin/competitions" : "/competitions";
}

export const competitionApi = {
  list(admin: boolean, status: CompetitionStatus | "", offset: number) {
    const query = new URLSearchParams({ offset: String(offset) });
    if (status) query.set("status", status);
    return profileRequest<{ items: Competition[]; nextOffset: number | null }>(base(admin) + "?" + query);
  },
  detail(admin: boolean, id: string) {
    return profileRequest<CompetitionDetails>(base(admin) + "/" + encodeURIComponent(id));
  },
  save(draft: CompetitionDraft, id?: string) {
    return profileRequest<{ id: string }>(base(true) + (id ? "/" + encodeURIComponent(id) : ""),
      draft, id ? "PATCH" : "POST");
  },
  action(admin: boolean, id: string, action: "join" | "leave" | "start" | "end" | "cancel", reason?: string) {
    return profileRequest<{ id: string }>(base(admin) + "/" + encodeURIComponent(id) + "/" + action, { reason }, "POST");
  },
};
