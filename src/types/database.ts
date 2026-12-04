export type GlobalRole = "user" | "global_admin";
export type EventRole = "host" | "staff" | "participant";
export type MemberStatus = "pending" | "approved" | "rejected" | "kicked";
export type ParticipationType = "exchange" | "attend_only";
export type DrawMode = "secret_santa" | "gift_number";
export type EventStatus = "open" | "drawing" | "completed";

export type DrawExperience = "live_stage" | "self_draw";

export interface ThemeConfig {
  preset?: string;
  primary: string;
  secondary: string;
  background: string;
  surface: string;
  text: string;
  drawModeUi?: DrawExperience;
}

export interface StageRevealItem {
  drawer_member_id: string;
  drawer_display_name: string;
  drawer_avatar_url: string | null;
  target_member_id: string;
  target_display_name: string;
  target_avatar_url: string | null;
  target_wish_note: string | null;
  assigned_gift_number: number | null;
  revealed_at: string;
}

export interface StageRevealResponse extends StageRevealItem {
  draw_mode: DrawMode;
  draw_round: number;
  remaining_count: number;
}

export interface DbUser {
  id: string;
  email: string | null;
  display_name: string;
  avatar_url: string | null;
  global_role: GlobalRole;
  is_banned: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbEvent {
  id: string;
  host_user_id: string;
  title: string;
  description: string | null;
  room_code: string;
  draw_mode: DrawMode;
  status: EventStatus;
  current_round: number;
  is_locked: boolean;
  self_reveal_open: boolean;
  require_approval: boolean;
  reveal_giver_on_gift_number: boolean;
  budget_min: number | null;
  budget_max: number | null;
  budget_text: string | null;
  rules_text: string | null;
  event_date: string | null;
  logo_url: string | null;
  banner_url: string | null;
  theme_config: ThemeConfig;
  is_suspended: boolean;
  suspended_reason: string | null;
  suspended_at: string | null;
  drawn_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbEventMember {
  id: string;
  event_id: string;
  user_id: string;
  role: EventRole;
  status: MemberStatus;
  participation_type: ParticipationType;
  display_name: string;
  avatar_url: string | null;
  wish_note: string | null;
  gift_brought: boolean;
  gift_received: boolean;
  brought_gift_number: number | null;
  joined_at: string;
  updated_at: string;
}

export interface EventPreview {
  id: string;
  title: string;
  description: string | null;
  draw_mode: DrawMode;
  status: EventStatus;
  is_locked: boolean;
  require_approval: boolean;
  budget_text: string | null;
  rules_text: string | null;
  event_date: string | null;
  logo_url: string | null;
  banner_url: string | null;
  theme_config: ThemeConfig;
  member_count: number;
}

export interface DrawRevealResult {
  draw_mode: DrawMode;
  draw_round: number;
  revealed_at: string;
  target_display_name: string | null;
  target_avatar_url: string | null;
  target_wish_note?: string | null;
  assigned_gift_number: number | null;
  my_brought_gift_number?: number | null;
}

export interface DrawProgressRow {
  member_id: string;
  display_name: string;
  avatar_url: string | null;
  brought_gift_number: number | null;
  gift_brought: boolean;
  gift_received: boolean;
  has_revealed: boolean;
  revealed_at: string | null;
}
