import React, { useState, useRef, useEffect, useMemo } from "react";

interface VoiceMessagePlayerProps {
  audioUrl: string;
  isMe: boolean;
  createdAt?: string;
}

function formatDuration(seconds: number): string {
  if (isNaN(seconds) || !isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

/* Smooth 220ms quartic morph between play triangle and pause bars */
const PLAY = [
  [7, 4, 13, 7.6, 13, 16.4, 7, 20],
  [13, 7.6, 19, 12, 19, 12, 13, 16.4],
];
const PAUSE = [
  [7, 5, 10.5, 5, 10.5, 19, 7, 19],
  [13.5, 5, 17, 5, 17, 19, 13.5, 19],
];

function PlayMark({ on }: { on: boolean }) {
  const [t, setT] = useState(on ? 1 : 0);
  const now = useRef(t);
  now.current = t;

  useEffect(() => {
    const from = now.current;
    const to = on ? 1 : 0;
    const t0 = performance.now();
    let raf = 0;
    const step = (ts: number) => {
      const u = Math.min(1, (ts - t0) / 220);
      setT(from + (to - from) * (1 - Math.pow(1 - u, 4)));
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on]);

  const d = PLAY.map((q, k) => {
    const p = q.map((v, i) => (v + (PAUSE[k][i] - v) * t).toFixed(2));
    return `M${p[0]} ${p[1]}L${p[2]} ${p[3]}L${p[4]} ${p[5]}L${p[6]} ${p[7]}Z`;
  }).join("");

  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/* Deterministic speech-shaped waveform bars seeded from audioUrl */
function buildWaveProfile(seedStr: string, count = 28): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    hash ^= i * 374761393;
    hash = Math.imul(hash, 668265263);
    const rand = ((hash >>> 0) % 1000) / 1000;
    const envelope = Math.sin((i / (count - 1)) * Math.PI) * 0.55 + 0.45;
    bars.push(Math.min(1, Math.max(0.14, (0.2 + rand * 0.8) * envelope)));
  }
  return bars;
}

export default function VoiceMessagePlayer({
  audioUrl,
  isMe,
  createdAt,
}: VoiceMessagePlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const waveRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef(0);
  const scrubbingRef = useRef(false);
  const durationRef = useRef(0);
  durationRef.current = duration;

  const waveBars = useMemo(() => buildWaveProfile(audioUrl, 28), [audioUrl]);

  const formattedTime = useMemo(() => {
    if (!createdAt) return "";
    try {
      return new Date(createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    } catch {
      return "";
    }
  }, [createdAt]);

  const paintProgress = (cur: number, dur: number) => {
    const ratio = dur > 0 && isFinite(dur) ? Math.min(1, Math.max(0, cur / dur)) : 0;
    waveRef.current?.style.setProperty("--prog", ratio.toFixed(4));
    if (timeRef.current) {
      timeRef.current.textContent = cur > 0.05 ? formatDuration(cur) : formatDuration(dur);
    }
  };

  useEffect(() => {
    const audio = new Audio(audioUrl);
    audioRef.current = audio;

    const syncDuration = () => {
      if (audio.duration && isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
        if (!scrubbingRef.current) {
          paintProgress(audio.currentTime, audio.duration);
        }
      }
    };

    const onLoadedMetadata = () => {
      if (audio.duration === Infinity) {
        // Chrome MediaRecorder blobs sometimes report Infinity until seeked
        audio.currentTime = 1e101;
        const onSeekFix = () => {
          audio.removeEventListener("timeupdate", onSeekFix);
          audio.currentTime = 0;
          syncDuration();
        };
        audio.addEventListener("timeupdate", onSeekFix);
      } else {
        syncDuration();
      }
    };

    const onEnded = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      setIsPlaying(false);
      paintProgress(0, durationRef.current);
    };

    const onError = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      setIsPlaying(false);
    };

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("durationchange", syncDuration);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);

    return () => {
      cancelAnimationFrame(rafRef.current);
      audio.pause();
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("durationchange", syncDuration);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
      audioRef.current = null;
    };
  }, [audioUrl]);

  useEffect(() => {
    if (!isPlaying) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      return;
    }

    const tick = () => {
      const audio = audioRef.current;
      if (!audio) return;
      const d = audio.duration && isFinite(audio.duration) ? audio.duration : durationRef.current;
      if (d > 0 && d !== durationRef.current) {
        setDuration(d);
      }
      if (!scrubbingRef.current) {
        paintProgress(audio.currentTime, d);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [isPlaying]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.playbackRate = playbackRate;
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
        })
        .catch((err) => {
          console.warn("Failed to play audio:", err);
        });
    }
  };

  const seekFromClientX = (clientX: number) => {
    const el = waveRef.current;
    const audio = audioRef.current;
    const d = audio?.duration && isFinite(audio.duration) ? audio.duration : durationRef.current;
    if (!el || !audio || !d || !isFinite(d)) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const newTime = ratio * d;
    audio.currentTime = newTime;
    paintProgress(newTime, d);
  };

  const cycleSpeed = () => {
    const nextRate = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
    setPlaybackRate(nextRate);
  };

  return (
    <div className="flex flex-col gap-1 w-full max-w-[280px] min-w-[205px] sm:w-72 select-none py-0.5">
      <div className="flex items-center gap-2.5">
        {/* Morphing Play/Pause disc */}
        <button
          type="button"
          onClick={togglePlay}
          className="size-9 sm:size-10 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 shadow-xs cursor-pointer"
          style={{
            backgroundColor: isMe
              ? "color-mix(in srgb, var(--m-primary-text) 16%, transparent)"
              : "var(--m-primary)",
            color: "var(--m-primary-text, #ffffff)",
          }}
          aria-label={isPlaying ? "Pause voice message" : "Play voice message"}
        >
          <PlayMark on={isPlaying} />
        </button>

        {/* Zero-render CSS variable scrubbable waveform */}
        <div className="flex-1 flex flex-col gap-1 min-w-0">
          <div
            ref={waveRef}
            className="vn-wave vn-scrub h-7 cursor-ew-resize touch-none"
            style={
              {
                "--n": waveBars.length,
                "--prog": 0,
                color: isMe ? "currentColor" : "var(--m-primary)",
              } as React.CSSProperties
            }
            onPointerDown={(e) => {
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                /* ignore */
              }
              scrubbingRef.current = true;
              seekFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (scrubbingRef.current) seekFromClientX(e.clientX);
            }}
            onPointerUp={(e) => {
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                /* ignore */
              }
              scrubbingRef.current = false;
            }}
            onPointerCancel={() => {
              scrubbingRef.current = false;
            }}
            title="Drag or click to scrub"
          >
            {waveBars.map((level, i) => (
              <i
                key={i}
                className="vn-bar"
                style={{ "--l": level.toFixed(3), "--i": i } as React.CSSProperties}
              />
            ))}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono opacity-80 leading-none">
            <span ref={timeRef} className="tabular-nums">
              {formatDuration(duration)}
            </span>

            <button
              type="button"
              onClick={cycleSpeed}
              className="text-[10px] font-bold px-1.5 py-0.5 rounded-full transition hover:opacity-100 opacity-80 cursor-pointer"
              style={{
                backgroundColor: isMe ? "rgba(255, 255, 255, 0.16)" : "var(--m-surface-alt)",
                border: isMe ? "1px solid rgba(255,255,255,0.22)" : "1px solid var(--m-border-light)",
              }}
              title="Change playback speed"
            >
              {playbackRate}x
            </button>
          </div>
        </div>
      </div>

      {formattedTime && (
        <div className="text-[10px] self-end opacity-60 font-medium select-none -mt-0.5 tabular-nums">
          {formattedTime}
        </div>
      )}
    </div>
  );
}
