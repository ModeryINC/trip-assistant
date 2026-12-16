#!/usr/bin/env node
// Generate a CSS linear() easing that feels physical: optional anticipation
// (a small move backwards), then a damped spring that accelerates, decelerates,
// overshoots the target and settles back onto it.
//
// Usage:
//   node spring-easing.mjs [--stiffness 170] [--damping 14] [--mass 1]
//                          [--anticipation 0.06] [--anticipation-share 0.15]
//                          [--points 40] [--name ease-spring] [--json]
//
// Prints a CSS custom property plus the recommended duration (the time the
// spring needs to settle), e.g.
//   --ease-spring: linear(0, 0.012 2.5%, ...);  /* duration: 520ms */
//
// Presets (pass --preset):
//   subtle   micro-interactions: ~2% overshoot, no anticipation, ~380ms
//   default  buttons, cards, menus: ~8% overshoot, 4% anticipation, ~600ms
//   bouncy   playful vibe: ~20% overshoot, 8% anticipation, ~840ms
// The duration includes the settle tail; the main move is over in ~half of it.

import { pathToFileURL } from 'node:url';

const PRESETS = {
  subtle: { stiffness: 380, damping: 30, mass: 1, anticipation: 0 },
  default: { stiffness: 300, damping: 22, mass: 1, anticipation: 0.04 },
  bouncy: { stiffness: 260, damping: 15, mass: 1, anticipation: 0.08 },
};

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

/** Position of a spring released from `x0` towards 1, at time t (seconds). */
function springAt(t, { stiffness, damping, mass }, x0) {
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  const d = x0 - 1; // displacement from target
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return (
      1 +
      Math.exp(-zeta * w0 * t) * (d * Math.cos(wd * t) + ((zeta * w0 * d) / wd) * Math.sin(wd * t))
    );
  }
  // critically damped / overdamped: no overshoot
  return 1 + d * (1 + w0 * t) * Math.exp(-w0 * t);
}

export function springEasing(opts = {}) {
  const preset = PRESETS[opts.preset ?? 'default'] ?? PRESETS.default;
  const p = {
    stiffness: Number(opts.stiffness ?? preset.stiffness),
    damping: Number(opts.damping ?? preset.damping),
    mass: Number(opts.mass ?? preset.mass),
    anticipation: Number(opts.anticipation ?? preset.anticipation),
    anticipationShare: Number(opts['anticipation-share'] ?? 0.15),
    points: Number(opts.points ?? 40),
  };
  const x0 = -p.anticipation;

  // settle time: last moment the spring is further than 0.5% from target
  const dt = 1 / 1000;
  let settle = 0;
  for (let t = 0; t < 10; t += dt) {
    if (Math.abs(springAt(t, p, x0) - 1) > 0.005) settle = t; // 0.5% is below what the eye notices
  }
  settle = Math.max(settle, 0.05);
  const springShare = p.anticipation > 0 ? 1 - p.anticipationShare : 1;
  const totalSeconds = settle / springShare;

  const stops = [];
  let maxValue = 0;
  for (let i = 0; i <= p.points; i++) {
    const u = i / p.points; // 0..1 of total duration
    let v;
    if (p.anticipation > 0 && u < p.anticipationShare) {
      // ease-in-out pull back to -anticipation
      const k = u / p.anticipationShare;
      v = -p.anticipation * (0.5 - 0.5 * Math.cos(Math.PI * k));
    } else {
      const k = p.anticipation > 0 ? (u - p.anticipationShare) / springShare : u;
      v = springAt(k * settle, p, x0);
    }
    if (i === p.points) v = 1;
    maxValue = Math.max(maxValue, v);
    stops.push([v, u]);
  }

  const css = `linear(${stops
    .map(([v, u], i) => {
      const val = Number(v.toFixed(4));
      if (i === 0 || i === stops.length - 1) return String(val);
      return `${val} ${Number((u * 100).toFixed(2))}%`;
    })
    .join(', ')})`;

  // round to a readable duration (multiples of 20ms)
  const durationMs = Math.round((totalSeconds * 1000) / 20) * 20;
  return {
    css,
    durationMs,
    overshoot: Number((maxValue - 1).toFixed(4)),
    anticipation: p.anticipation,
    params: p,
  };
}

const isCli = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isCli) {
  const args = parseArgs(process.argv.slice(2));
  const r = springEasing(args);
  if (args.json) console.log(JSON.stringify(r, null, 2));
  else {
    const name = args.name ?? 'ease-spring';
    console.log(`--${name}: ${r.css};`);
    console.log(
      `/* duration: ${r.durationMs}ms · overshoot: ${(r.overshoot * 100).toFixed(1)}% · anticipation: ${(r.anticipation * 100).toFixed(1)}% */`,
    );
  }
}
