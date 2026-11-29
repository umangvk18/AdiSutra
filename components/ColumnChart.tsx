"use client";

import { useState } from "react";

const SAGE = "#4F7C6C";
const INK = "#33473F";
const GRID = "#C9A15A";

export type Column = { key: string; label: string; value: number; detail: string };

/**
 * Single-series column chart (one hue, so no legend -- the card title names
 * it). Columns are capped at 24px wide, rounded only at the data end, and
 * grow from one baseline. Tap a column to see its numbers; the busiest
 * column is labelled until something is selected.
 */
export function ColumnChart({
  title,
  columns,
  format,
  footnote,
}: {
  title: string;
  columns: Column[];
  format: (n: number) => string;
  footnote?: string;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const W = 360;
  const H = 120;
  const LABEL = 18;
  const TOP = 14;
  const max = Math.max(...columns.map((c) => c.value), 1);
  const slot = W / Math.max(columns.length, 1);
  const barW = Math.min(24, Math.max(6, slot - 6));
  const maxIndex = columns.findIndex((c) => c.value === max);

  return (
    <div className="rounded-2xl border border-gold/20 bg-white p-4">
      <h2 className="text-sm font-medium text-sage-dark/80">{title}</h2>
      <p className="mb-1 h-5 text-sm font-medium text-sage-dark">
        {selected !== null ? columns[selected].detail : <span className="text-xs font-normal text-sage-dark/40">Tap a bar for details</span>}
      </p>
      <svg viewBox={`0 0 ${W} ${H + LABEL}`} className="w-full" role="img" aria-label={title}>
        <line x1={0} y1={H} x2={W} y2={H} stroke={GRID} strokeOpacity={0.3} strokeWidth={1} />
        {columns.map((c, i) => {
          const h = c.value > 0 ? Math.max(2, (c.value / max) * (H - TOP)) : 0;
          const x = i * slot + (slot - barW) / 2;
          const y = H - h;
          const r = Math.min(4, h);
          const isSel = selected === i;
          // Path: square at the baseline, 4px rounded corners at the top.
          const d =
            h > 0
              ? `M${x},${H} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${H} Z`
              : "";
          return (
            <g key={c.key} onClick={() => setSelected(isSel ? null : i)} className="cursor-pointer">
              {/* Hit target: the whole slot, bigger than the bar. */}
              <rect x={i * slot} y={0} width={slot} height={H + LABEL} fill="transparent" />
              {h > 0 && <path d={d} fill={SAGE} opacity={selected === null || isSel ? 1 : 0.35} />}
              {selected === null && i === maxIndex && c.value > 0 && (
                <text x={x + barW / 2} y={y - 4} textAnchor="middle" fontSize={9} fill={INK} opacity={0.7}>
                  {format(c.value)}
                </text>
              )}
              <text x={x + barW / 2} y={H + 13} textAnchor="middle" fontSize={9} fill={INK} opacity={isSel ? 1 : 0.5}>
                {c.label}
              </text>
            </g>
          );
        })}
      </svg>
      {footnote && <p className="mt-1 text-xs text-sage-dark/50">{footnote}</p>}
    </div>
  );
}
