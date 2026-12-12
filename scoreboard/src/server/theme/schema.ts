// Theme pack format (contracts/theme-pack.md). Everything visible comes from here (FR-011); the
// code only knows neutral ids (FR-012).

import { z } from "zod";

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be a #rrggbb color");
const id = z.string().regex(/^[a-z0-9-]+$/, "must be a lowercase id");
const assetPath = z.string().regex(/^assets\/[\w./-]+$/, "must be a path under assets/");

export const soundKeySchema = z.enum([
  "first",
  "second",
  "toast",
  "countdown",
  "reveal",
  "champion",
]);

const audioClip = z.object({
  file: z.string().regex(/^assets\/(?:[\w-]+\/)*[\w-]+\.(m4a|mp3|wav)$/),
  seconds: z.number().positive().max(8),
});
const voiceClip = audioClip.extend({ label: z.string().min(1) });
export const projectorAudioSchema = z.object({
  version: z.literal(1),
  themeId: id,
  announcements: z.record(id, voiceClip),
  stufferIntros: z.record(id, voiceClip),
  milestoneFirsts: z.record(id, voiceClip),
  stufferFirsts: z.record(id, voiceClip),
  effects: z.record(z.enum([...soundKeySchema.options, "herald-bell"] as const), audioClip),
  ambient: z
    .object({
      flock: audioClip,
      straggler: audioClip,
      camels: audioClip.optional(),
      star: audioClip.optional(),
      sleigh: audioClip.optional(),
    })
    .optional(),
});
export type ProjectorAudioManifest = z.infer<typeof projectorAudioSchema>;

export const announcementPresetSchema = z.object({
  id,
  emoji: z.string().min(1).max(8),
  title: z.string().min(1).max(80),
  subtitle: z.string().max(160).default(""),
  sound: soundKeySchema.optional(),
});

export const awardCategorySchema = z.object({
  id,
  type: z.enum(["most-points", "judged", "side-prize"]),
  name: z.string().min(1),
  randomDraw: z.boolean().optional(),
  /** One line for hosts: who earns it and when to give it. */
  hint: z.string().max(200).optional(),
  /** What the winner takes home, e.g. "☕ Coffee gift card". Shown to hosts only. */
  prize: z.string().max(80).optional(),
});

export const themeSchema = z
  .object({
    id,
    appName: z.string().min(1),
    eventName: z.string().min(1),
    palette: z.object({
      background: color,
      text: color,
      accent: color,
      muted: color,
      /** Optional festive colours for decorations on phones and host screens. */
      secondary: color.optional(),
      tertiary: color.optional(),
    }),
    fonts: z.object({ display: z.string(), body: z.string() }).partial().default({}),
    art: z
      .object({
        background: assetPath.optional(),
        particle: z.enum(["snow", "confetti", "stars", "none"]).default("confetti"),
        scene: z.literal("winter-village").optional(),
      })
      .default({ particle: "confetti" }),
    sounds: z
      .object({
        first: assetPath,
        second: assetPath,
        toast: assetPath,
        countdown: assetPath,
        reveal: assetPath,
        champion: assetPath,
      })
      .partial()
      .default({}),
    strings: z.record(z.string(), z.string()).default({}),
    categories: z.record(z.string(), z.string()).default({}),
    milestones: z
      .record(z.string(), z.object({ name: z.string().optional(), flavor: z.string().optional() }))
      .default({}),
    bonusTypes: z
      .array(
        z.object({
          id,
          name: z.string().min(1),
          points: z
            .number()
            .int()
            .refine((n) => n !== 0),
          /** One line for hosts: what the team did to earn it. */
          hint: z.string().max(200).optional(),
        }),
      )
      .default([]),
    challengePresets: z
      .array(
        z.object({
          id,
          title: z.string().min(1),
          description: z.string().default(""),
          basePoints: z.number().int().positive(),
        }),
      )
      .default([]),
    announcements: z.array(announcementPresetSchema).default([]),
    awardCategories: z.array(awardCategorySchema).min(1),
  })
  .superRefine((theme, ctx) => {
    const mostPoints = theme.awardCategories.filter((c) => c.type === "most-points");
    if (mostPoints.length !== 1 || theme.awardCategories.at(-1)?.type !== "most-points") {
      ctx.addIssue({
        code: "custom",
        path: ["awardCategories"],
        message: "must end with exactly one most-points category (revealed last, FR-023)",
      });
    }
  });

export const catalogSchema = z
  .array(
    z.object({
      id,
      name: z.string().min(1),
      category: id,
      basePoints: z.number().int().positive(),
      hint: z.string().default(""),
      level: z.enum(["normal", "big"]).default("normal"),
    }),
  )
  .min(1)
  .superRefine((items, ctx) => {
    const seen = new Set<string>();
    for (const [i, m] of items.entries()) {
      if (seen.has(m.id))
        ctx.addIssue({ code: "custom", path: [i, "id"], message: `duplicate id ${m.id}` });
      seen.add(m.id);
    }
  });

export type Theme = z.infer<typeof themeSchema>;
export type Catalog = z.infer<typeof catalogSchema>;
export type AwardCategory = z.infer<typeof awardCategorySchema>;
export type SoundKey = z.infer<typeof soundKeySchema>;
export type AnnouncementPreset = z.infer<typeof announcementPresetSchema>;
