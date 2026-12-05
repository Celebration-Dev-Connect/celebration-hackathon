import type { AudioClip } from "./projector-audio-pack";

/** One audio channel for the room. Keep decode, cancellation and mute in one place. */
export class ProjectorAudio {
  private context?: AudioContext;
  private muted = true;
  private buffers = new Map<AudioClip["source"], Promise<AudioBuffer>>();
  private playing?: { priority: number; sources: AudioBufferSourceNode[] };

  async unlock() {
    this.context ??= new AudioContext();
    await this.context.resume();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stop();
  }

  resetCache() {
    this.buffers.clear();
  }

  private stop() {
    this.playing?.sources.forEach((source) => source.stop());
    this.playing = undefined;
  }

  private decode(context: AudioContext, source: AudioClip["source"]) {
    let buffer = this.buffers.get(source);
    if (!buffer) {
      const bytes =
        typeof source === "string"
          ? fetch(source).then((response) => {
              if (!response.ok) throw new Error("Scoreboard sound unavailable.");
              return response.arrayBuffer();
            })
          : source.arrayBuffer();
      buffer = bytes.then((data) => context.decodeAudioData(data));
      this.buffers.set(source, buffer);
    }
    return buffer;
  }

  play(clips: AudioClip[], priority = 0): (() => void) | undefined {
    const context = this.context;
    if (!context || this.muted || !clips.length || (this.playing?.priority ?? 0) > priority) return;
    this.stop();
    const playback = { priority, sources: [] as AudioBufferSourceNode[] };
    this.playing = playback;
    void Promise.all(
      clips.map(async (clip) => {
        try {
          return { buffer: await this.decode(context, clip.source), gap: clip.gap ?? 0 };
        } catch {
          return null;
        }
      }),
    ).then((decoded) => {
      if (this.playing !== playback) return;
      let time = context.currentTime;
      for (const clip of decoded) {
        if (!clip) continue;
        const source = context.createBufferSource();
        source.buffer = clip.buffer;
        source.connect(context.destination);
        source.start(time);
        time += clip.buffer.duration + clip.gap;
        playback.sources.push(source);
      }
      const last = playback.sources.at(-1);
      if (last) {
        last.onended = () => {
          if (this.playing === playback) this.playing = undefined;
        };
      } else {
        this.playing = undefined;
      }
    });
    return () => {
      if (this.playing === playback) this.stop();
    };
  }
}
