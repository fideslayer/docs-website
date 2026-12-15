import { AbsoluteFill, Audio, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import data from './data.json';

// Brand values come from the design-system tokens (tokens/core.json: Swiss roles and the primary action).
const color = { ink: '#111111', paper: '#ffffff', muted: '#5c5c5c', rule: '#bdbdbd', go: '#0b7a3e' };
const font = '-apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif';

type Scene = {
  id: string; step?: number; title: string; subtitle?: string; kind: 'card' | 'foot';
  start: number; frames: number; audio: string; audioDelay: number; footage?: string;
  cues: { from: number; to: number; text: string }[]; points?: string[];
};
const scenes = data.scenes as Scene[];
const TOTAL = data.stepCount;
const BAR = 84;
const CAPTION = 130;

const Counter = ({ step, title }: { step: number; title: string }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: BAR, background: color.paper, borderBottom: '2px solid ' + color.rule, display: 'flex', gap: 20, alignItems: 'center', padding: '0 48px', fontFamily: font, zIndex: 10 }}>
    <div style={{ background: color.ink, color: color.paper, borderRadius: 999, padding: '8px 24px', fontSize: 32, fontWeight: 700 }}>Step {step} of {TOTAL}</div>
    <div style={{ color: color.ink, fontSize: 36, fontWeight: 700 }}>{title}</div>
    <div style={{ marginLeft: 'auto', color: color.muted, fontSize: 28, fontWeight: 700, letterSpacing: 4 }}>FIDESLAYER</div>
  </div>
);

const Progress = ({ step }: { step: number }) => (
  <div style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: 8, background: 'rgba(0,0,0,.12)', zIndex: 10 }}>
    <div style={{ width: (step / TOTAL) * 100 + '%', height: '100%', background: color.go }} />
  </div>
);

const Caption = ({ scene }: { scene: Scene }) => {
  const f = useCurrentFrame();
  const cue = scene.cues.find((c) => f >= c.from && f < c.to);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 8, height: CAPTION, display: 'flex', justifyContent: 'center', alignItems: 'center', background: '#111', zIndex: 10 }}>
      {cue ? <div style={{ maxWidth: 1700, color: color.paper, fontFamily: font, fontSize: 38, lineHeight: 1.25, textAlign: 'center' }}>{cue.text}</div> : null}
    </div>
  );
};

// Footage keeps its 16:9 shape inside the area between the step bar and the caption band.
const Footage = ({ scene }: { scene: Scene }) => {
  const h = 1080 - BAR - CAPTION - 8;
  const w = (h * 16) / 9;
  return (
    <AbsoluteFill style={{ background: '#1e1e2e' }}>
      <div style={{ position: 'absolute', top: BAR, left: (1920 - w) / 2, width: w, height: h }}>
        <OffthreadVideo src={staticFile(scene.footage!)} muted style={{ width: w, height: h }} />
      </div>
    </AbsoluteFill>
  );
};

const Card = ({ scene }: { scene: Scene }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 12], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ background: color.paper, fontFamily: font, color: color.ink, justifyContent: 'center', padding: '0 160px 120px', opacity: o }}>
      <div style={{ position: 'absolute', left: 160, top: 90, fontSize: 30, fontWeight: 700, letterSpacing: 4 }}>FIDESLAYER</div>
      <div style={{ fontSize: 96, fontWeight: 800, lineHeight: 1.05, maxWidth: 1500 }}>{scene.title}</div>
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
    </AbsoluteFill>
  );
};

export const Video = () => (
  <AbsoluteFill style={{ background: color.paper }}>
    {scenes.map((s) => (
      <Sequence key={s.id} from={s.start} durationInFrames={s.frames}>
        {s.kind === 'card' ? <Card scene={s} /> : <Footage scene={s} />}
        {s.step ? (
          <>
            <Counter step={s.step} title={s.title} />
            <Progress step={s.step} />
          </>
        ) : null}
        <Sequence from={s.audioDelay}>
          <Audio src={staticFile(s.audio)} />
        </Sequence>
        <Caption scene={s} />
      </Sequence>
    ))}
  </AbsoluteFill>
);
