import type { ThemeInfo } from "./theme";
import type { CelebrationEvent, SoundKey } from "./types";
import type { ProjectorAudioManifest } from "@/server/theme/schema";

interface TeamVoice {
  name: string;
  file: Blob;
  seconds: number;
}

export type TeamVoices = Record<string, TeamVoice>;

export interface AudioClip {
  source: Blob | string;
  seconds: number;
  gap?: number;
}

async function teamVoiceRequest(themeId: string, teamVoices?: TeamVoices): Promise<TeamVoices> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("scoreboard-projector-audio", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("packs");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("packs", teamVoices ? "readwrite" : "readonly");
      const store = tx.objectStore("packs");
      // The previous browser-imported pack used the same teamVoices property.
      const request = teamVoices ? store.put({ teamVoices }, themeId) : store.get(themeId);
      tx.oncomplete = () =>
        resolve(teamVoices ?? (request.result as { teamVoices?: TeamVoices })?.teamVoices ?? {});
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function restoreTeamVoices(themeId: string) {
  return teamVoiceRequest(themeId);
}

export function saveTeamVoices(themeId: string, voices: TeamVoices) {
  return teamVoiceRequest(themeId, voices);
}

export async function readTeamVoice(file: File, name: string): Promise<TeamVoice> {
  if (!/\.(wav|mp3|m4a)$/i.test(file.name) || !file.size || file.size > 2_000_000) {
    throw new Error("Choose a WAV, MP3, or M4A name clip under 2 MB.");
  }
  const decode = new OfflineAudioContext(1, 1, 44100);
  const audio = await decode.decodeAudioData(await file.arrayBuffer());
  if (audio.duration > 2.5 || audio.duration < 0.1) {
    throw new Error("Use a team name clip between 0.1 and 2.5 seconds.");
  }
  return { name, file, seconds: audio.duration };
}

function bundledClip(entry: { file: string; seconds: number }): AudioClip {
  return { source: `/theme/${entry.file}`, seconds: entry.seconds };
}

export function shepherdCue(ambient: ProjectorAudioManifest["ambient"]): AudioClip[] {
  if (!ambient) return [];
  const flock = bundledClip(ambient.flock);
  return [{ ...flock, gap: Math.max(0, 2.2 - flock.seconds) }, bundledClip(ambient.straggler)];
}

/** One ambient clip for a lull scene, played `repeat` times with `gap` seconds between. */
export function ambientCue(
  ambient: ProjectorAudioManifest["ambient"],
  key: "camels" | "star" | "sleigh",
  repeat = 1,
  gap = 0,
): AudioClip[] {
  const entry = ambient?.[key];
  if (!entry) return [];
  return Array.from({ length: repeat }, () => ({ ...bundledClip(entry), gap }));
}

export function soundCue(theme: ThemeInfo | undefined, key: SoundKey): AudioClip[] {
  if (theme?.projectorAudio) return [bundledClip(theme.projectorAudio.effects[key])];
  const source = theme?.sounds[key];
  return source ? [{ source, seconds: 0 }] : [];
}

export function eventCue(
  event: CelebrationEvent,
  theme: ThemeInfo | undefined,
  teamVoices: TeamVoices,
): AudioClip[] {
  const { announcement, firstPlace } = event;
  const pack = theme?.projectorAudio;
  if (announcement) {
    if (pack) {
      const collection = announcement.stuffer ? pack.stufferIntros : pack.announcements;
      const entry = announcement.presetId && collection[announcement.presetId];
      if (entry && entry.label === announcement.title) return [bundledClip(entry)];
      if (announcement.stuffer) return [bundledClip(pack.effects["herald-bell"])];
    }
    return announcement.stuffer ? [] : soundCue(theme, announcement.sound ?? "first");
  }
  if (event.level === "banner") return soundCue(theme, "second");
  if (event.level === "toast") return soundCue(theme, "toast");
  if (pack && firstPlace?.presetId) {
    const collection = firstPlace.kind === "milestone" ? pack.milestoneFirsts : pack.stufferFirsts;
    const phrase = collection[firstPlace.presetId];
    if (phrase?.label === event.label) {
      const bell = bundledClip(pack.effects["herald-bell"]);
      const teamVoice = event.team.id && teamVoices[event.team.id];
      const nameClip =
        teamVoice && teamVoice.name === event.team.name
          ? [{ source: teamVoice.file, seconds: teamVoice.seconds, gap: 0.14 }]
          : [];
      return [bell, ...nameClip, bundledClip(phrase), bell];
    }
  }
  return soundCue(theme, "first");
}
