import { AbsoluteFill, Audio, Easing, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import data from './data.json';
import { color, font } from './theme';

type Rect = { x: number; y: number; w: number; h: number };
type Click = { t: number; label: string; rect: Rect };
type Scene = {
  id: string; step?: number; title: string; subtitle?: string; kind: 'card' | 'web' | 'term';
  start: number; frames: number; audio: string; audioDelay: number; footage?: string; footFrom?: number;
  cues: { from: number; to: number; text: string }[]; clicks: Click[]; points?: string[];
};
const scenes = data.scenes as Scene[];
const TOTAL = data.stepCount;

const Counter = ({ step, title }: { step: number; title: string }) => (
  <div style={{ position: 'absolute', left: 40, top: 32, display: 'flex', gap: 16, alignItems: 'center', fontFamily: font, zIndex: 10 }}>
    <div style={{ background: color.ink, color: color.paper, borderRadius: 999, padding: '10px 22px', fontSize: 30, fontWeight: 700 }}>Step {step} of {TOTAL}</div>
    <div style={{ background: 'rgba(255,255,255,.94)', color: color.ink, borderRadius: 999, padding: '10px 22px', fontSize: 30, fontWeight: 600, border: `2px solid ${color.rule}` }}>{title}</div>
  </div>
);

const Progress = ({ step }: { step: number }) => (
  <div style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: 8, background: 'rgba(0,0,0,.12)', zIndex: 10 }}>
    <div style={{ width: `${(step / TOTAL) * 100}%`, height: '100%', background: color.go }} />
  </div>
);

const Caption = ({ scene }: { scene: Scene }) => {
  const f = useCurrentFrame();
  const cue = scene.cues.find((c) => f >= c.from && f < c.to);
  if (!cue) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 56, display: 'flex', justifyContent: 'center', zIndex: 10 }}>
      <div style={{ maxWidth: 1500, background: 'rgba(17,17,17,.88)', color: color.paper, fontFamily: font, fontSize: 38, lineHeight: 1.3, padding: '16px 32px', borderRadius: 12, textAlign: 'center' }}>{cue.text}</div>
    </div>
  );
};

const Footage = ({ scene }: { scene: Scene }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = f / fps;
  // Zoom toward the clicked control, hold, then ease back.
  let scale = 1;
  let cx = 960;
  let cy = 540;
  let ring = 0;
  let rect: Rect | null = null;
  for (const c of scene.clicks) {
    const rel = t - c.t;
    if (rel > -0.9 && rel < 2.4) {
      const s = interpolate(rel, [-0.9, -0.2, 1.4, 2.4], [1, 1.5, 1.5, 1], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
      if (s > scale) { scale = s; cx = c.rect.x + c.rect.w / 2; cy = c.rect.y + c.rect.h / 2; }
      if (rel > -0.4 && rel < 1.6) {
        ring = interpolate(rel, [-0.4, 0, 1.6], [0, 1, 0.55], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        rect = c.rect;
      }
    }
  }
  const tx = Math.min(Math.max(cx, 960 / scale), 1920 - 960 / scale);
  const ty = Math.min(Math.max(cy, 540 / scale), 1080 - 540 / scale);
  return (
    <AbsoluteFill style={{ background: color.paper, overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `scale(${scale})`, transformOrigin: `${tx}px ${ty}px` }}>
        <OffthreadVideo src={staticFile(scene.footage!)} startFrom={scene.footFrom ?? 0} muted style={{ width: 1920, height: 1080 }} />
        {rect && ring > 0 ? (
          <div style={{ position: 'absolute', left: rect.x - 10, top: rect.y - 10, width: rect.w + 20, height: rect.h + 20, border: `5px solid ${color.primary}`, borderRadius: 12, opacity: ring, boxShadow: `0 0 0 6px rgba(49,91,220,${0.18 * ring})` }} />
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Card = ({ scene }: { scene: Scene }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 12], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ background: color.paper, fontFamily: font, color: color.ink, justifyContent: 'center', padding: '0 160px', opacity: o }}>
      <div style={{ position: 'absolute', left: 160, top: 90, fontSize: 30, fontWeight: 700, letterSpacing: 4 }}>FIDESLAYER</div>
      {scene.step ? <div style={{ fontSize: 40, fontWeight: 700, color: color.go, marginBottom: 20 }}>STEP {scene.step} OF {TOTAL}</div> : null}
      <div style={{ fontSize: scene.step ? 110 : 96, fontWeight: 800, lineHeight: 1.05, maxWidth: 1500 }}>{scene.title}</div>
      {scene.subtitle ? <div style={{ fontSize: 42, color: color.muted, marginTop: 28 }}>{scene.subtitle}</div> : null}
      {scene.points ? (
        <div style={{ marginTop: 44, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {scene.points.map((p) => (
            <div key={p} style={{ fontSize: 40, display: 'flex', gap: 18, alignItems: 'center' }}>
              <span style={{ color: color.go, fontWeight: 800 }}>+</span>
              {p}
            </div>
          ))}
        </div>
      ) : null}
      <div style={{ position: 'absolute', left: 0, bottom: 0, height: 8, width: '100%', background: color.rule }}>
        {scene.step ? <div style={{ width: `${(scene.step / TOTAL) * 100}%`, height: '100%', background: color.go }} /> : null}
      </div>
    </AbsoluteFill>
  );
};

export const Video = () => (
  <AbsoluteFill style={{ background: color.paper }}>
    {scenes.map((s) => (
      <Sequence key={s.id + s.kind} from={s.start} durationInFrames={s.frames}>
        {s.kind === 'card' ? (
          <Card scene={s} />
        ) : (
          <>
            <Footage scene={s} />
            {s.step ? (
              <>
                <Counter step={s.step} title={s.title} />
                <Progress step={s.step} />
              </>
            ) : null}
          </>
        )}
        {s.audio ? (
          <Sequence from={s.audioDelay}>
            <Audio src={staticFile(s.audio)} />
          </Sequence>
        ) : null}
        <Caption scene={s} />
      </Sequence>
    ))}
  </AbsoluteFill>
);
