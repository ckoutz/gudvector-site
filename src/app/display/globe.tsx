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
const FRAME_MS = 1000 / 30;
const GLIDE_MS = 3000;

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
    const born = performance.now();
    let last = 0;
    let raf = 0;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      // A few ms of slack so a 60 Hz screen draws every other frame (30 fps), not every third.
      if (now - last < FRAME_MS - 4) return;
      last = now;
      const lat0 = mid[0];
      const lon0 = mid[1] + 0.12 * Math.sin((now - born) / 9000);
      const sl = Math.sin(lat0);
      const cl = Math.cos(lat0);
      const proj = ([la, lo]: LL): [number, number, boolean] => {
        const cd = Math.cos(lo - lon0);
        const vis = sl * Math.sin(la) + cl * Math.cos(la) * cd >= 0;
        return [size / 2 + R * Math.cos(la) * Math.sin(lo - lon0), size / 2 - R * (cl * Math.sin(la) - sl * Math.cos(la) * cd), vis];
      };
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 2, 0, 2 * Math.PI);
      ctx.clip();
      ctx.fillStyle = "#0f2c4a";
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, R, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = "#3d6b4f";
      ctx.strokeStyle = "#5c8a6c";
      ctx.lineWidth = 0.7;
      for (const ring of land()) {
        ctx.beginPath();
        let open = false;
        let any = false;
        for (let i = 0; i < ring.length; i += 2) {
          const [x, y, vis] = proj([ring[i], ring[i + 1]]);
          if (!vis) {
            open = false;
            continue;
          }
          any = true;
          if (open) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
          open = true;
        }
        if (any) {
          ctx.fill();
          ctx.stroke();
        }
      }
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
        ctx.fillStyle = "#ffffff";
        ctx.fillText(code, x + 7, y - 6);
      }
      const at = p ?? (route.percent != null && !route.landed ? along(A, B, done) : null);
      if (at) {
        const [x, y] = proj(at);
        const [x2, y2] = proj(along(at, B, Math.min(1, 20 / Math.max(20, distanceNm(at, B)))));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(y2 - y, x2 - x) + Math.PI / 2);
        ctx.fillStyle = "#2f7de1";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(8, 9);
        ctx.lineTo(0, 5);
        ctx.lineTo(-8, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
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
