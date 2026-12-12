"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ambientCue, shepherdCue, type AudioClip } from "@/lib/projector-audio-pack";
import type { ProjectorAudio } from "@/lib/projector-audio";
import type { ThemeInfo } from "@/lib/theme";
import { lulls, pickLull, type Lull } from "@/lib/lulls";
import styles from "./ProjectorScenery.module.css";

function lullCue(scene: Lull["id"], ambient: AmbientAudio): { delay: number; clips: AudioClip[] } {
  switch (scene) {
    case "shepherd":
      return { delay: 2100, clips: shepherdCue(ambient) };
    case "camels":
      return { delay: 2500, clips: ambientCue(ambient, "camels", 2, 1.2) };
    case "meteor":
      return { delay: 150, clips: ambientCue(ambient, "star") };
    case "sleigh":
      return { delay: 300, clips: ambientCue(ambient, "sleigh") };
  }
}
type AmbientAudio = NonNullable<ThemeInfo["projectorAudio"]>["ambient"];
const FIRST_LULL_MS = 120_000;
const BETWEEN_LULLS_MS = 180_000;
const houses = [2.2, 4.1, 2.8, 5.1, 3.4, 2.4, 4.5, 3, 3.7, 2.5, 4.2, 3];
const trees = [3.7, 5.6, 4.6];

export function villageStage(presetId?: string) {
  switch (presetId) {
    case "lunch":
      return 1;
    case "thirty-minutes":
      return 2;
    case "demos-soon":
      return 3;
    default:
      return 0;
  }
}

export function Village({
  stage,
  still,
  villageLights,
}: {
  stage: number;
  still: boolean;
  villageLights: boolean;
}) {
  const twinkling = still ? "" : styles.twinkling;
  return (
    <div className={styles.village} aria-hidden data-village-stage={stage}>
      {houses.map((height, i) => (
        <span className={styles.house} key={i} style={{ height: `${height}vh` }}>
          <span
            className={i < stage * 3 ? (still ? styles.litWindow : styles.lightUp) : styles.window}
          />
          {villageLights && (
            <span className={`${styles.roofLights} ${twinkling}`}>
              <span />
              <span />
              <span />
              <span />
            </span>
          )}
        </span>
      ))}
      <span className={styles.grove}>
        {trees.map((height) => (
          <span key={height} className={styles.tree} style={{ height: `${height}vh` }}>
            {villageLights && (
              <span className={`${styles.treeLights} ${twinkling}`}>
                <span />
                <span />
                <span />
                <span />
                <span />
              </span>
            )}
          </span>
        ))}
      </span>
    </div>
  );
}

function Walker({ kind }: { kind: "shepherd" | "bearer" }) {
  return (
    <span className={`${styles.walker} ${styles[kind]}`}>
      <span className={styles.head} />
      <span className={styles.robe} />
      {kind === "shepherd" && <span className={styles.crook} />}
    </span>
  );
}

function Sheep({ lagging = false }: { lagging?: boolean }) {
  return (
    <span className={`${styles.sheep} ${lagging ? styles.straggler : ""}`}>
      <span className={styles.fleece} />
    </span>
  );
}

function LullSprite({
  scene,
  audio,
  ambient,
}: {
  scene: Lull["id"];
  audio: ProjectorAudio;
  ambient: AmbientAudio;
}) {
  useEffect(() => {
    const { delay, clips } = lullCue(scene, ambient);
    if (!clips.length) return;
    let stop: (() => void) | undefined;
    const timer = setTimeout(() => {
      stop = audio.play(clips, -1);
    }, delay);
    return () => {
      clearTimeout(timer);
      stop?.();
    };
  }, [scene, audio, ambient]);

  return (
    <div className={styles.lull} aria-hidden data-lull={scene}>
      {scene === "shepherd" && (
        <div className={styles.flock}>
          <Sheep lagging />
          <Sheep />
          <Sheep />
          <Sheep />
          <Walker kind="shepherd" />
        </div>
      )}
      {scene === "camels" && (
        <div className={styles.caravan}>
          <span className={styles.leadStar} />
          <span className={styles.camel}>🐫</span>
          <span className={styles.camel}>🐫</span>
          <span className={styles.camel}>🐫</span>
        </div>
      )}
      {scene === "meteor" && (
        <span className={styles.meteor}>
          <span className={styles.sparks} />
        </span>
      )}
      {scene === "sleigh" && (
        <div className={styles.sleigh}>
          <span className={styles.reindeer}>🦌</span>
          <span className={styles.reindeer}>🦌</span>
          <span className={styles.reindeer}>🦌</span>
          <span className={styles.santa}>
            🛷<span className={styles.rider}>🎅</span>
          </span>
        </div>
      )}
    </div>
  );
}

function LullRotation({
  next,
  audio,
  ambient,
}: {
  next: RefObject<number>;
  audio: ProjectorAudio;
  ambient: AmbientAudio;
}) {
  const [scene, setScene] = useState<Lull>();

  useEffect(() => {
    let timer = setTimeout(begin, FIRST_LULL_MS);
    function begin() {
      next.current = pickLull(next.current < 0 ? undefined : next.current);
      const current = lulls[next.current]!;
      setScene(current);
      timer = setTimeout(() => {
        setScene(undefined);
        timer = setTimeout(begin, BETWEEN_LULLS_MS);
      }, current.duration);
    }
    return () => clearTimeout(timer);
  }, [next]);

  return scene && <LullSprite scene={scene.id} audio={audio} ambient={ambient} />;
}

export function ProjectorScenery({
  stage,
  still,
  villageLights,
  idle,
  audio,
  ambient,
}: {
  stage: number;
  still: boolean;
  villageLights: boolean;
  idle: boolean;
  audio: ProjectorAudio;
  ambient: AmbientAudio;
}) {
  const next = useRef(-1);
  return (
    <>
      <Village stage={stage} still={still} villageLights={villageLights} />
      {idle && !still && <LullRotation next={next} audio={audio} ambient={ambient} />}
    </>
  );
}

export function CelebrationSprite({ kind }: { kind: "guidingStar" | "pizza" }) {
  if (kind === "guidingStar") return <span className={styles.guidingStar} aria-hidden />;
  return (
    <div className={styles.procession} aria-hidden>
      <Walker kind="bearer" />
      <span className={styles.pizza} />
      <Walker kind="bearer" />
    </div>
  );
}

export function PanelSprite({ kind }: { kind: "ornament" | "stocking" }) {
  return <span className={`${styles.panelSprite} ${styles[kind]}`} aria-hidden />;
}
