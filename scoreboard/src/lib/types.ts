// Shapes shared by the server and the pages (contracts/http-api.md).

export interface TeamView {
  id: string;
  name: string;
  slug: string;
  color: string;
  emoji: string;
  total: number;
  completed: number;
  rank: number;
  appUrl: string | null;
  repoUrl: string | null;
}

export interface TickerItem {
  awardId: number;
  teamName: string;
  teamColor: string;
  label: string;
  points: number;
  order: number | null;
  at: string;
}

export interface OpenFirst {
  milestoneId: string;
  label: string;
  categoryLabel: string;
  firstOpen: boolean;
}

export interface StateView {
  rev: number;
  settings: {
    scoringOpen: boolean;
    scoringClosesAt: string | null;
    muted: boolean;
    villageLights: boolean;
    reducedMotion: boolean;
  };
  teams: TeamView[];
  ticker: TickerItem[];
  openFirsts: OpenFirst[];
  challenge: null | {
    id: string;
    title: string;
    description: string;
    basePoints: number;
    endsAt: string;
  };
  ceremony: CeremonyView;
}

export type StateResponse = StateView | { unchanged: true; rev: number };

export type SoundKey = "first" | "second" | "toast" | "countdown" | "reveal" | "champion";

export type CelebrationLevel = "grand" | "full" | "banner" | "toast" | "announcement";

export interface Announcement {
  emoji: string;
  title: string;
  subtitle?: string;
  sound?: SoundKey;
  presetId?: string;
  /** A challenge launch plays audio while the existing challenge card is visible. */
  stuffer?: true;
  challengeId?: string;
}

export interface CelebrationEvent {
  id: number;
  level: CelebrationLevel;
  team: { id?: string; name: string; color: string; emoji: string };
  label: string;
  points: number;
  order: number | null;
  announcement?: Announcement;
  firstPlace?: { kind: "milestone" | "stuffer"; presetId?: string };
}

export interface ProjectorFeed {
  events: CelebrationEvent[];
  commands: {
    id: number;
    action: "skip" | "replay" | "announce";
    event?: CelebrationEvent;
    announcement?: Announcement;
  }[];
  /** Event ids whose awards were undone recently: drop them if still queued. */
  undone: number[];
  maxId: number;
}

export interface RevealedWinner {
  categoryId: string;
  name: string;
  type: "most-points" | "judged" | "side-prize";
  team?: { name: string; color: string; emoji: string };
  person?: { displayName: string; teamName?: string };
  note?: string | null;
  /** Most Points only: the top total was shared (the leader reached it first). */
  tie?: boolean;
  /** Random-draw side prizes: checked-in names for the projector's draw animation. */
  drawPool?: string[];
  revealedAt?: string;
}

export interface CeremonyView {
  step: {
    index: number;
    total: number;
    categoryId: string;
    name: string;
    type: RevealedWinner["type"];
    phase: "buildup" | "revealed";
  } | null;
  /** The winner on screen now (only once its step is revealed). */
  current?: RevealedWinner;
  /** Everything revealed so far: side prizes given during the day, then ceremony reveals. */
  revealed: RevealedWinner[];
  /** A side prize revealed in the last 20 s outside the ceremony (e.g. the door prize at lunch). */
  spotlight?: RevealedWinner;
}
