import React, { useRef } from 'react';
import { Pause, Play } from 'lucide-react';
import { MONTHS, OPPOSITE, SEASON } from './theme';

interface Props {
  m: number;
  onMonth: (m: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
  bars: { len: number; fill: string }[]; // len in 0..1, one per month
  caption: string;
}

const R = 130, TRACK = 80, BAR0 = 96, BARMAX = 30, SEG = (2 * Math.PI) / 12;
const pt = (r: number, a: number) => `${r * Math.sin(a)},${-r * Math.cos(a)}`;
const sector = (r0: number, r1: number, a0: number, a1: number) =>
  `M${pt(r1, a0)}A${r1},${r1} 0 0 1 ${pt(r1, a1)}L${pt(r0, a1)}A${r0},${r0} 0 0 0 ${pt(r0, a0)}Z`;

/** Circular year: drag the knob (or anywhere on the ring), use arrow keys, or press play to spin through the months. */
export const YearDial: React.FC<Props> = ({ m, onMonth, playing, onTogglePlay, bars, caption }) => {
  const i = m - 1;
  // Turn the short way round so December → January doesn't spin backwards.
  const rot = useRef(0);
  rot.current += ((((i * 30 - rot.current) % 360) + 540) % 360) - 180;
  const dragging = useRef(false);

  const toMonth = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const a = Math.atan2(e.clientX - (b.left + b.width / 2), -(e.clientY - (b.top + b.height / 2)));
    return (Math.round(((a + 2 * Math.PI) % (2 * Math.PI)) / SEG) % 12) + 1;
  };
  const progress = `M${pt(TRACK, 0)}A${TRACK},${TRACK} 0 ${i > 6 ? 1 : 0} 1 ${pt(TRACK, i * SEG + 0.001)}`;

  return (
    <div
      className="dial glass"
      role="slider" tabIndex={0} aria-label="Month of the year"
      aria-valuemin={1} aria-valuemax={12} aria-valuenow={m} aria-valuetext={MONTHS[i]}
      onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); onMonth(toMonth(e)); }}
      onPointerMove={(e) => { if (dragging.current) { const next = toMonth(e); if (next !== m) onMonth(next); } }}
      onPointerUp={() => { dragging.current = false; }}
      onKeyDown={(e) => {
        const d = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 } as Record<string, number>)[e.key];
        if (d) { e.preventDefault(); e.stopPropagation(); onMonth(((i + d + 12) % 12) + 1); }
      }}
    >
      <svg viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`} aria-hidden="true">
        {bars.map((b, j) => (
          <path key={j} className="bar" fill={b.fill} d={sector(BAR0, BAR0 + Math.max(3, b.len * BARMAX), j * SEG - SEG / 2 + 0.03, j * SEG + SEG / 2 - 0.03)} />
        ))}
        <circle className="track" r={TRACK} />
        <path className="progress" d={progress} />
        {MONTHS.map((k, j) => <text key={k} className="mlabel" x={TRACK * Math.sin(j * SEG)} y={-TRACK * Math.cos(j * SEG)}>{k[0]}</text>)}
        <g className="hand" style={{ transform: `rotate(${rot.current}deg)` }}>
          <circle className="knob" cy={-TRACK} r={13} />
          {/* Counter-rotated so the letter stays upright while the hand turns. */}
          <text className="kl" y={-TRACK} style={{ transform: `rotate(${-rot.current}deg)` }}>{MONTHS[i][0]}</text>
        </g>
        <text className="cap" y={-30}>{caption}</text>
        <text className="cm" y={-2}>{MONTHS[i]}</text>
        <text className="hemi" y={16}>N {SEASON[i]} · S {OPPOSITE[SEASON[i]]}</text>
      </svg>
      <button type="button" className="dial-play" aria-label={playing ? 'Pause' : 'Play the year'} aria-pressed={playing}
        onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onClick={onTogglePlay}>
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
    </div>
  );
};
