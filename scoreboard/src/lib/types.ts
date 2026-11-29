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
  ceremony: { step: number | null; revealed: unknown[] };
}

export type StateResponse = StateView | { unchanged: true; rev: number };

export type CelebrationLevel = "grand" | "full" | "banner" | "toast";

export interface CelebrationEvent {
  id: number;
  level: CelebrationLevel;
  team: { name: string; color: string; emoji: string };
  label: string;
  points: number;
  order: number | null;
}

export interface ProjectorFeed {
  events: CelebrationEvent[];
  commands: { id: number; action: "skip" | "replay"; event?: CelebrationEvent }[];
  /** Event ids whose awards were undone recently: drop them if still queued. */
  undone: number[];
  maxId: number;
}
