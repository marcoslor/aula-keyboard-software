import { fadeOf, toneIn, type Colorway } from '@/lib/colorways';
import { MODEL_LIST, type Model } from '@/lib/models';

/** Case around the keys, in key units. */
const RIM = 0.45;
/** The widest one, so that all of them are drawn to the same scale. */
const WIDEST = Math.max(...MODEL_LIST.map((m) => m.width)) + RIM * 2;

/** A keyboard from straight above, in one of its colours. As big as its place, or `toScale` with the others. */
export function BoardShape({ model, colorway, toScale }: { model: Model; colorway: Colorway; toScale?: boolean }) {
  const { caps, fade, case: shell, knob } = colorway;
  const rows = fade && fadeOf(fade, model);
  const w = model.width + RIM * 2;
  const h = model.height + RIM * 2;
  return (
    <svg className="board-shape" viewBox={`${-RIM} ${-RIM} ${w} ${h}`} style={{ width: toScale ? `${(w / WIDEST) * 100}%` : undefined }} aria-hidden>
      <rect x={-RIM} y={-RIM} width={w} height={h} rx="0.5" fill={shell.bottom} />
      <rect x={0.2 - RIM} y={0.2 - RIM} width={w - 0.4} height={h - 0.4} rx="0.35" fill={shell.top} />
      {model.keys.map((k) => (
        <rect key={k.index} x={k.x + 0.05} y={k.y + 0.05} width={k.w - 0.1} height={k.h - 0.1} rx="0.16" fill={rows?.get(k.row) ?? caps[toneIn(colorway, k)].cap} />
      ))}
      {model.knob && <circle cx={model.knob.x} cy={model.knob.y} r="0.5" fill={knob?.ring} />}
    </svg>
  );
}
