import { z } from "zod";
import type { ThemeInfo } from "./theme";
import type { CelebrationEvent, SoundKey } from "./types";

const soundKeys = [
  "first",
  "second",
  "toast",
  "countdown",
  "reveal",
  "champion",
  "herald-bell",
] as const;
const asset = z.object({
  file: z.string().regex(/^[\w-]+\/[\w-]+\.wav$/),
  seconds: z.number().positive().max(8),
});
const voiceAsset = asset.extend({ label: z.string().min(1) });
const manifestSchema = z.object({
  version: z.literal(1),
  themeId: z.string().min(1),
  announcements: z.record(z.string(), voiceAsset),
  stufferIntros: z.record(z.string(), voiceAsset),
  milestoneFirsts: z.record(z.string(), voiceAsset),
  stufferFirsts: z.record(z.string(), voiceAsset),
  effects: z.record(z.enum(soundKeys), asset),
});

export interface TeamVoice {
  name: string;
  file: Blob;
  seconds: number;
}

export interface AudioPack {
  manifest: z.infer<typeof manifestSchema>;
  files: Record<string, Blob>;
  teamVoices: Record<string, TeamVoice>;
}

export interface AudioClip {
  source: Blob | string;
  seconds: number;
  gap?: number;
}

export async function readAudioPack(files: FileList, themeId: string): Promise<AudioPack> {
  const selected = Array.from(files);
  const rootManifest = selected.find((file) =>
    /^[^/]+\/manifest\.json$/.test(file.webkitRelativePath),
  );
  if (!rootManifest) throw new Error("Choose the unzipped audio pack folder.");
  const manifest = manifestSchema.safeParse(JSON.parse(await rootManifest.text()));
  if (!manifest.success) throw new Error("This audio pack manifest is invalid.");
  if (manifest.data.themeId !== themeId) {
    throw new Error("This audio pack is for a different scoreboard theme.");
  }
  const root = rootManifest.webkitRelativePath.split("/")[0];
  const byPath = new Map(selected.map((file) => [file.webkitRelativePath, file]));
  const entries = [
    ...Object.values(manifest.data.effects),
    ...Object.values(manifest.data.announcements),
    ...Object.values(manifest.data.stufferIntros),
    ...Object.values(manifest.data.milestoneFirsts),
    ...Object.values(manifest.data.stufferFirsts),
  ];
  const audio: Record<string, Blob> = {};
  for (const entry of entries) {
    const file = byPath.get(`${root}/${entry.file}`);
    if (!file?.size || file.size > 2_000_000)
      throw new Error(`Missing or invalid clip: ${entry.file}`);
    audio[entry.file] = file;
  }
  return { manifest: manifest.data, files: audio, teamVoices: {} };
}

async function localPackRequest(
  themeId: string,
  write?: AudioPack,
): Promise<AudioPack | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("scoreboard-projector-audio", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("packs");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("packs", write ? "readwrite" : "readonly");
      const store = tx.objectStore("packs");
      const request = write ? store.put(write, themeId) : store.get(themeId);
      tx.oncomplete = () => resolve(write ? undefined : (request.result as AudioPack | undefined));
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function restoreAudioPack(themeId: string) {
  return localPackRequest(themeId);
}

export function saveAudioPack(pack: AudioPack) {
  return localPackRequest(pack.manifest.themeId, pack);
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

type Asset = z.infer<typeof asset>;

function localClip(pack: AudioPack, entry: Asset | undefined): AudioClip[] {
  const source = entry && pack.files[entry.file];
  return source ? [{ source, seconds: entry.seconds }] : [];
}

export function soundCue(
  pack: AudioPack | undefined,
  theme: ThemeInfo | undefined,
  key: SoundKey,
): AudioClip[] {
  if (pack) return localClip(pack, pack.manifest.effects[key]);
  const source = theme?.sounds[key];
  return source ? [{ source, seconds: 0 }] : [];
}

export function eventCue(
  event: CelebrationEvent,
  pack: AudioPack | undefined,
  theme: ThemeInfo | undefined,
): AudioClip[] {
  const { announcement, firstPlace } = event;
  if (announcement) {
    if (pack) {
      const collection = announcement.stuffer
        ? pack.manifest.stufferIntros
        : pack.manifest.announcements;
      const entry = announcement.presetId && collection[announcement.presetId];
      if (entry && entry.label === announcement.title) return localClip(pack, entry);
      if (announcement.stuffer) {
        return localClip(pack, pack.manifest.effects["herald-bell"]);
      }
    }
    return announcement.stuffer ? [] : soundCue(pack, theme, announcement.sound ?? "first");
  }
  if (event.level === "banner") return soundCue(pack, theme, "second");
  if (event.level === "toast") return soundCue(pack, theme, "toast");
  if (pack && firstPlace?.presetId) {
    const collection =
      firstPlace.kind === "milestone" ? pack.manifest.milestoneFirsts : pack.manifest.stufferFirsts;
    const phrase = collection[firstPlace.presetId];
    if (phrase?.label === event.label) {
      const bell = localClip(pack, pack.manifest.effects["herald-bell"]);
      const teamVoice = event.team.id && pack.teamVoices[event.team.id];
      const nameClip =
        teamVoice && teamVoice.name === event.team.name
          ? [{ source: teamVoice.file, seconds: teamVoice.seconds, gap: 0.14 }]
          : [];
      return [...bell, ...nameClip, ...localClip(pack, phrase), ...bell];
    }
  }
  return soundCue(pack, theme, "first");
}
