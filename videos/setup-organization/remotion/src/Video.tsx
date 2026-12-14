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

// Seconds of typing per field in the recording (characters x 0.085).
const TYPED: Record<string, number> = { email: 2.5, 'workspace name': 1.5, 'system name': 1, 'environment name': 0.6, 'initial prompt': 5.4, 'flow prompt': 11 };

const BAR = 84;
const Counter = ({ step, title }: { step: number; title: string }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: BAR, background: color.paper, borderBottom: `2px solid ${color.rule}`, display: 'flex', gap: 20, alignItems: 'center', padding: '0 48px', fontFamily: font, zIndex: 10 }}>
    <div style={{ background: color.ink, color: color.paper, borderRadius: 999, padding: '8px 24px', fontSize: 32, fontWeight: 700 }}>Step {step} of {TOTAL}</div>
    <div style={{ color: color.ink, fontSize: 36, fontWeight: 700 }}>{title}</div>
    <div style={{ marginLeft: 'auto', color: color.muted, fontSize: 28, fontWeight: 700, letterSpacing: 4 }}>FIDESLAYER</div>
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
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 40, display: 'flex', justifyContent: 'center', zIndex: 10 }}>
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
  let cy = 540;
  let ring = 0;
  let rect: Rect | null = null;
  for (const c of scene.clicks) {
    // Typed fields: keep the zoom until the text is fully typed (85 ms per character in the recording).
    const hold = Math.max(0, (TYPED[c.label] ?? 0) + 0.6 - 1.4);
    const r = c.rect;
    // Popup items report rectangles outside the frame: no zoom or ring for those.
    const inFrame = r.x >= 0 && r.y >= 0 && r.x + r.w <= 1920 && r.y + r.h <= 1080;
    if (!inFrame) continue;
    // Zoom is anchored at the left edge, so it never crops the left of the page. It shrinks if the control would leave the frame.
    const maxScale = Math.max(1, Math.min(1.3, 1920 / (r.x + r.w + 60)));
    const rel = t - c.t;
    if (rel > -0.9 && rel < 2.4 + hold) {
      const s = interpolate(rel, [-0.9, -0.2, 1.4 + hold, 2.4 + hold], [1, maxScale, maxScale, 1], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
      if (s > scale) { scale = s; cy = r.y + r.h / 2; }
      if (rel > -0.4 && rel < 1.6 + hold) {
        ring = interpolate(rel, [-0.4, 0, 1.6 + hold], [0, 1, 0.55], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        rect = r;
      }
    }
  }
  const tx = 0;
  const ty = Math.min(0, Math.max(1080 - 1080 * scale, 540 - scale * cy));
  const fit = (1080 - BAR) / 1080;
  return (
    <AbsoluteFill style={{ background: '#e9ecf1' }}>
      <div style={{ position: 'absolute', left: (1920 - 1920 * fit) / 2, top: BAR, width: 1920 * fit, height: 1080 * fit, overflow: 'hidden', background: color.paper }}>
       <div style={{ width: 1920, height: 1080, transform: `scale(${fit})`, transformOrigin: '0 0' }}>
        <div style={{ width: 1920, height: 1080, position: 'relative', overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `translate(${tx}px, ${ty}px) scale(${scale})`, transformOrigin: '0 0' }}>
        <OffthreadVideo src={staticFile(scene.footage!)} startFrom={scene.footFrom ?? 0} muted style={{ width: 1920, height: 1080 }} />
        {rect && ring > 0 ? (
          <div style={{ position: 'absolute', left: rect.x - 10, top: rect.y - 10, width: rect.w + 20, height: rect.h + 20, border: `5px solid ${color.primary}`, borderRadius: 12, opacity: ring, boxShadow: `0 0 0 6px rgba(49,91,220,${0.18 * ring})` }} />
        ) : null}
      </AbsoluteFill>
        </div>
       </div>
      </div>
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
