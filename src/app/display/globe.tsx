"use client";

import { useEffect, useRef } from "react";
import type { FlightRoute, LiveFlight } from "@/lib/household";
import { LAND } from "./land";

// A slowly turning globe for Cam's flight, drawn on a plain 2D canvas (no WebGL,
// no map tiles). It animates only while mounted (the plane panel is open), at
// most 30 frames a second, and moves the plane between updates by dead
// reckoning along the stored route, gliding to each new real position.

type LL = [number, number]; // radians: lat, lon
const RAD = Math.PI / 180;
const NM = 3440.065;
const FRAME_MS = 1000 / 20;
const GLIDE_MS = 3000;

// An original top-down business-jet outline (swept wings, two engines on the
// rear fuselage, T-tail), nose up, about 27 px long. Right side, then mirrored.
const HALF: [number, number][] = [
  [0, -13.5], [1.4, -11.5], [1.8, -7], [1.9, -2.5], [11.5, 3.2], [11.5, 4.6], [2, 2.6],
  [2, 5.2], [4.4, 5.4], [4.6, 9.2], [2, 9.4], [1.3, 11], [5.4, 12.6], [5.4, 13.6], [0, 13.2],
];
// Plane colours, easy to change: all white, light gray wing and tail edges,
// thin red, gray and black stripes along the middle, and a dark outline so it
// shows on land and ocean alike.
const JET_BODY = "#ffffff";
const JET_EDGE = "#c4c9cf";
const JET_RED = "#d0202e";
const JET_GRAY = "#a3a9b0";
const JET_BLACK = "#16181b";
const JET_OUTLINE = "#1a1d22";
const WING_EDGE: [number, number][] = [[2, 1.5], [11.5, 3.9], [11.5, 4.6], [2, 2.6]];
const TAIL_EDGE: [number, number][] = [[-5.4, 13], [5.4, 13], [5.4, 13.6], [-5.4, 13.6]];
// Three thin parallel stripes nose to tail, the fin seen edge-on included.
const stripe = (x0: number, x1: number): [number, number][] => [[x0, -10.8], [x1, -10.8], [x1, 13.2], [x0, 13.2]];
const STRIPES: [string, [number, number][]][] = [
  [JET_RED, stripe(-1.45, -0.6)],
  [JET_GRAY, stripe(-0.45, 0.45)],
  [JET_BLACK, stripe(0.6, 1.45)],
];
const JET: [number, number][] = [...HALF, ...HALF.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y])];

let rings: Float32Array[] | null = null;
function land() {
  rings ??= LAND.split(";").map((r) => {
    const n = r.split(",").map(Number);
    const out = new Float32Array(n.length);
    for (let i = 0; i < n.length; i += 2) {
      out[i] = (n[i + 1] / 10) * RAD;
      out[i + 1] = (n[i] / 10) * RAD;
    }
    return out;
  });
  return rings;
}

const vec = ([la, lo]: LL) => [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
const angle = (a: LL, b: LL) => {
  const [x1, y1, z1] = vec(a);
  const [x2, y2, z2] = vec(b);
  return Math.acos(Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2)));
};

// The point a fraction t of the way along the great circle a→b.
export function along(a: LL, b: LL, t: number): LL {
  const d = angle(a, b);
  if (d < 1e-9) return a;
  const s1 = Math.sin((1 - t) * d) / Math.sin(d);
  const s2 = Math.sin(t * d) / Math.sin(d);
  const [x1, y1, z1] = vec(a);
  const [x2, y2, z2] = vec(b);
  const x = s1 * x1 + s2 * x2;
  const y = s1 * y1 + s2 * y2;
  const z = s1 * z1 + s2 * z2;
  return [Math.atan2(z, Math.hypot(x, y)), Math.atan2(y, x)];
}

export const distanceNm = (a: LL, b: LL) => angle(a, b) * NM;

// How far p is from the great circle through a and b.
export function offRouteNm(p: LL, a: LL, b: LL): number {
  const [x1, y1, z1] = vec(a);
  const [x2, y2, z2] = vec(b);
  const n = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-9) return distanceNm(p, a);
  const [x, y, z] = vec(p);
  return Math.asin(Math.min(1, Math.abs(x * n[0] + y * n[1] + z * n[2]) / len)) * NM;
}

export const toLL = (lat: number, lon: number): LL => [lat * RAD, lon * RAD];

// Where the plane is now: its last real position moved on toward the arrival
// airport at its last ground speed, never past the airport.
export function reckon(from: LL, to: LL, speedKt: number, seconds: number): LL {
  const left = distanceNm(from, to);
  if (left < 0.5 || speedKt <= 0) return from;
  return along(from, to, Math.min(1, (speedKt * seconds) / 3600 / left));
}

export function Globe({ route, live, size = 300 }: { route: FlightRoute; live: LiveFlight | null; size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plane = useRef<{ from: LL; to: LL; at: number; speed: number; seen: number } | null>(null);

  const o = route.origin;
  const d = route.destination;
  const lat = live?.latitude;
  const lon = live?.longitude;
  const airborne = !!live?.airborne;
  const speed = live?.speed_kt ?? 0;
  const seenAt = live?.seen_at ? Date.parse(live.seen_at) : 0;

  // A new real position: glide from wherever the plane is drawn now.
  // On the ground it stays where it was seen, with no dead reckoning.
  useEffect(() => {
    if (lat == null || lon == null) {
      if (live && !airborne) plane.current = null;
      return;
    }
    const real: LL = [lat * RAD, lon * RAD];
    const prev = plane.current;
    plane.current = { from: prev ? current(prev, d, Date.now()) : real, to: real, at: Date.now(), speed: airborne ? speed : 0, seen: seenAt };
  }, [lat, lon, airborne, speed, seenAt, d, live]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !o || !d) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = size * dpr;
    el.height = size * dpr;
    ctx.scale(dpr, dpr);
    const A: LL = [o.latitude * RAD, o.longitude * RAD];
    const B: LL = [d.latitude * RAD, d.longitude * RAD];
    const mid = along(A, B, 0.5);
    const span = angle(A, B);
    const zoom = Math.max(1, Math.min(4, 0.8 / Math.max(Math.sin(span / 2 + 0.08), 0.2)));
    const R = (size / 2 - 4) * zoom;
    const lat0 = mid[0];
    const lon0 = mid[1];
    const sl = Math.sin(lat0);
    const cl = Math.cos(lat0);
    const proj = ([la, lo]: LL): [number, number, boolean] => {
      const cd = Math.cos(lo - lon0);
      const vis = sl * Math.sin(la) + cl * Math.cos(la) * cd >= 0;
      return [size / 2 + R * Math.cos(la) * Math.sin(lo - lon0), size / 2 - R * (cl * Math.sin(la) - sl * Math.cos(la) * cd), vis];
    };
    // A coast that runs behind the globe is closed along the rim, the short
    // way round from where it leaves sight to where it comes back.
    const outline = (g: CanvasRenderingContext2D, ring: ArrayLike<number>): boolean => {
      const n = ring.length / 2;
      const pts = Array.from({ length: n }, (_, k) => proj([ring[2 * k], ring[2 * k + 1]]));
      const start = pts.findIndex((q) => q[2]);
      if (start < 0) return false;
      const c = size / 2;
      let gone: number | null = null;
      let prev = pts[start];
      g.beginPath();
      for (let j = 0; j <= n; j++) {
        const q = pts[(start + j) % n];
        if (q[2]) {
          if (j === 0) g.moveTo(q[0], q[1]);
          else {
            if (gone !== null) {
              const back = Math.atan2(q[1] - c, q[0] - c);
              let turn = back - gone;
              while (turn > Math.PI) turn -= 2 * Math.PI;
              while (turn <= -Math.PI) turn += 2 * Math.PI;
              g.arc(c, c, R, gone, back, turn < 0);
              gone = null;
            }
            g.lineTo(q[0], q[1]);
          }
          prev = q;
        } else if (gone === null) {
          gone = Math.atan2(prev[1] - c, prev[0] - c);
          g.lineTo(c + R * Math.cos(gone), c + R * Math.sin(gone));
        }
      }
      g.closePath();
      return true;
    };
    // The globe holds still, so ocean and land are drawn once and reused every frame.
    const bg = document.createElement("canvas");
    bg.width = size * dpr;
    bg.height = size * dpr;
    const g = bg.getContext("2d");
    if (g) {
      g.scale(dpr, dpr);
      g.beginPath();
      g.arc(size / 2, size / 2, size / 2 - 2, 0, 2 * Math.PI);
      g.clip();
      g.fillStyle = "#0f2c4a";
      g.beginPath();
      g.arc(size / 2, size / 2, R, 0, 2 * Math.PI);
      g.fill();
      g.fillStyle = "#3d6b4f";
      g.strokeStyle = "#5c8a6c";
      g.lineWidth = 0.7;
      for (const ring of land()) {
        if (outline(g, ring)) {
          g.fill();
          g.stroke();
        }
      }
    }
    let last = 0;
    let raf = 0;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden || now - last < FRAME_MS - 4) return;
      last = now;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(bg, 0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 2, 0, 2 * Math.PI);
      ctx.clip();
      const p = plane.current ? current(plane.current, d, Date.now()) : null;
      const done = route.landed ? 1 : p ? Math.max(0, Math.min(1, 1 - distanceNm(p, B) / Math.max(1, distanceNm(A, B)))) : (route.percent ?? 0) / 100;
      const arc = (t0: number, t1: number, dash: number[]) => {
        ctx.setLineDash(dash);
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const [x, y] = proj(along(A, B, t0 + ((t1 - t0) * i) / 48));
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      };
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#ffffff";
      arc(0, done, []);
      ctx.strokeStyle = "#ffffffaa";
      arc(done, 1, [6, 6]);
      ctx.setLineDash([]);
      ctx.font = "bold 13px system-ui, sans-serif";
      for (const [pt, code] of [[A, o.code], [B, d.code]] as const) {
        const [x, y] = proj(pt);
        ctx.fillStyle = "#ffd54a";
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, 2 * Math.PI);
        ctx.fill();
        // The code sits beside its dot, flipped to whichever side keeps it inside the circle.
        const w = ctx.measureText(code).width;
        const edge = size / 2 - 6;
        const left = Math.hypot(x + 7 + w - size / 2, y - size / 2) > edge;
        const below = y - 20 < size / 2 - Math.sqrt(Math.max(0, edge * edge - (x - size / 2) ** 2));
        ctx.fillStyle = "#ffffff";
        ctx.fillText(code, left ? x - 7 - w : x + 7, below ? y + 17 : y - 6);
      }
      const at = p ?? (route.percent != null && !route.landed ? along(A, B, done) : null);
      if (at) {
        const [x, y] = proj(at);
        const [x2, y2] = proj(along(at, B, Math.min(1, 20 / Math.max(20, distanceNm(at, B)))));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(y2 - y, x2 - x) + Math.PI / 2);
        const shape = (pts: [number, number][]) => {
          ctx.beginPath();
          pts.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
          ctx.closePath();
        };
        ctx.fillStyle = JET_BODY;
        ctx.strokeStyle = JET_OUTLINE;
        ctx.lineWidth = 1.2;
        ctx.shadowColor = "#0008";
        ctx.shadowBlur = 3;
        shape(JET);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.stroke();
        ctx.fillStyle = JET_EDGE;
        for (const side of [1, -1]) {
          shape(WING_EDGE.map(([ex, ey]): [number, number] => [ex * side, ey]));
          ctx.fill();
        }
        shape(TAIL_EDGE);
        ctx.fill();
        for (const [colour, pts] of STRIPES) {
          ctx.fillStyle = colour;
          shape(pts);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [o, d, size, route.percent, route.landed]);

  if (!o || !d) return null;
  return <canvas ref={canvas} role="img" aria-label={`Globe: ${o.code} to ${d.code}`} style={{ width: size, height: size }} className="mx-auto block" />;
}

// The drawn position: gliding over 3 s from the old spot to the new real one,
// then moving on by dead reckoning from when that position was seen.
function current(p: { from: LL; to: LL; at: number; speed: number; seen: number }, d: FlightRoute["destination"], now: number): LL {
  const dest: LL | null = d ? [d.latitude * RAD, d.longitude * RAD] : null;
  const ahead = dest ? reckon(p.to, dest, p.speed, Math.max(0, (now - (p.seen || p.at)) / 1000)) : p.to;
  const t = Math.min(1, (now - p.at) / GLIDE_MS);
  if (t >= 1) return ahead;
  const ease = t * t * (3 - 2 * t);
  return along(p.from, ahead, ease);
}
