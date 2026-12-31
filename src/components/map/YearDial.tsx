import React, { useRef } from 'react';
import { Pause, Play } from 'lucide-react';
import { MONTHS, OPPOSITE, SEASON, pt, sector } from './theme';

interface Props {
  m: number;
  onMonth: (m: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
  bars: { len: number; fill: string }[]; // len in 0..1, one per month
  caption: string;
  band?: { months: number[]; peak?: number; className: string }; // when a picked phenomenon is on (#10)
}

const R = 130, TRACK = 80, BAR0 = 96, BARMAX = 30, SEG = (2 * Math.PI) / 12;

/** Circular year: drag the knob (or anywhere on the ring), use arrow keys, or press play to spin through the months. */
export const YearDial: React.FC<Props> = ({ m, onMonth, playing, onTogglePlay, bars, caption, band }) => {
  const i = m - 1;
  // Turn the short way round so December → January doesn't spin backwards.
  const rot = useRef(0);
  rot.current += ((((i * 30 - rot.current) % 360) + 540) % 360) - 180;
  const dragging = useRef(false);

  const polar = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - (b.left + b.width / 2), y = e.clientY - (b.top + b.height / 2);
    return { r: (Math.hypot(x, y) / (b.width / 2)) * R, month: (Math.round(((Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI)) / SEG) % 12) + 1 };
  };
  const progress = `M${pt(TRACK, 0)}A${TRACK},${TRACK} 0 ${i > 6 ? 1 : 0} 1 ${pt(TRACK, i * SEG + 0.001)}`;

  return (
    <div
      className="dial glass"
      onPointerDown={(e) => {
        const p = polar(e);
        if (p.r < TRACK - 16) return; // the centre text and play button are not part of the ring
        dragging.current = true;
        onMonth(p.month);
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => { if (dragging.current) { const next = polar(e).month; if (next !== m) onMonth(next); } }}
      onPointerUp={() => { dragging.current = false; }}
    >
      <svg
        viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`}
        role="slider" tabIndex={0} aria-label="Month of the year"
        aria-valuemin={1} aria-valuemax={12} aria-valuenow={m} aria-valuetext={MONTHS[i]}
        onKeyDown={(e) => {
          const d = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 } as Record<string, number>)[e.key];
          if (d) { e.preventDefault(); e.stopPropagation(); onMonth(((i + d + 12) % 12) + 1); }
        }}
      >
        {bars.map((b, j) => (
          <path key={j} className="bar" fill={b.fill} d={sector(BAR0, BAR0 + Math.max(3, b.len * BARMAX), j * SEG - SEG / 2 + 0.03, j * SEG + SEG / 2 - 0.03)} />
        ))}
        <circle className="track" r={TRACK} />
        <path className="progress" d={progress} />
        {band?.months.map((k) => (
          <path key={`band${k}`} className={`band ${band.className}${k === band.peak ? ' peak' : ''}`} d={sector(86, 95, (k - 1.5) * SEG + 0.01, (k - 0.5) * SEG - 0.01)} />
        ))}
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
      <button type="button" className="dial-play" aria-label={playing ? 'Pause' : 'Play the year'} aria-pressed={playing} onClick={onTogglePlay}>
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
    </div>
  );
};
