"use client";

import { useCallback, useEffect, useState } from "react";
import type { FlightAirport, FlightRoute, LiveFlight } from "@/lib/household";
import type { Theme } from "./counter";
import { demoName } from "@/lib/demo";
import { CloseX } from "./close-x";
import { Globe, offRouteNm, toLL } from "./globe";

const GLOW = "#2f7de1";

const Plane = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
  </svg>
);

// Where today's flight is: every 5 minutes for the glow, every minute while the panel is open.
// No flight set means no lookups at all.
export function useFlight(callsign: string | null, open: boolean) {
  const [live, setLive] = useState<LiveFlight | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/display/flight", { cache: "no-store" });
      if (res.ok) setLive((await res.json()) as LiveFlight);
    } catch {}
  }, []);
  useEffect(() => {
    if (!callsign) return;
    const tick = () => {
      if (!document.hidden) void load();
    };
    const first = setTimeout(tick, 0);
    const every = setInterval(tick, open ? 60_000 : 300_000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, [callsign, open, load]);
  const shown = callsign && live?.flight?.callsign === callsign ? live : null;
  return { live: shown, reload: load };
}

// Shown beside Timer on a day Cam is working (or has a flight set); glows while he is in the air.
export function FlightButton({ theme, onOpen, airborne }: { theme: Theme; onOpen: () => void; airborne: boolean }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={demoName(airborne ? "Cam's flight, in the air" : "Cam's flight")}
      className="relative flex h-11 w-11 items-center justify-center rounded-full border"
      style={airborne ? { borderColor: GLOW, background: GLOW, color: "#fff", boxShadow: `0 0 14px 3px ${GLOW}99` } : { borderColor: theme.line, background: theme.panel, color: theme.ink }}
    >
      {airborne && <span aria-hidden className="absolute -inset-1 animate-pulse rounded-full border-2" style={{ borderColor: GLOW }} />}
      <Plane />
    </button>
  );
}

const ago = (iso: string | null) => {
  if (!iso) return "";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  return min < 1 ? "just now" : min === 1 ? "1 min ago" : min < 90 ? `${min} min ago` : `${Math.round(min / 60)} h ago`;
};

const COMPASS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];

export function FlightPanel({
  theme,
  onClose,
  callsign,
  live,
  onChanged,
  tz,
}: {
  theme: Theme;
  tz: string;
  onClose: () => void;
  callsign: string | null;
  live: LiveFlight | null;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  // FlightAware's route: asked for once each time the panel opens.
  const [route, setRoute] = useState<FlightRoute | null>(null);
  // Whose flight the route is for, so a ✕ never hides a leg of the flight before.
  const [routeFor, setRouteFor] = useState<string | null>(null);
  const [asks, setAsks] = useState(0);
  useEffect(() => {
    if (!callsign) return;
    let live = true;
    fetch("/display/flight/route", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<FlightRoute>) : null))
      .then((r) => {
        if (!live) return;
        setRoute(r);
        setRouteFor(callsign);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [callsign, asks]);
  // A fresh position far off the stored route: ask once more while open (Oma
  // decides whether that's worth a FlightAware lookup).
  const [strayed, setStrayed] = useState(false);
  const off =
    route?.origin && route.destination && live?.airborne && live.latitude != null && live.longitude != null
      ? offRouteNm(toLL(live.latitude, live.longitude), toLL(route.origin.latitude, route.origin.longitude), toLL(route.destination.latitude, route.destination.longitude))
      : 0;
  if (off > 30 && !strayed) {
    setStrayed(true);
    setAsks((n) => n + 1);
  }
  const [opened] = useState(() => Date.now());
  const time = (iso: string, zone: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone });
  const dayOf = (at: string | number, zone: string) => new Date(at).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: zone });
  // "Sat Dec 5, " unless it's today at home.
  const date = (iso: string) => (dayOf(iso, tz) === dayOf(opened, tz) ? "" : `${dayOf(iso, tz)}, `);
  // "Pacific", "Eastern", "Japan": the zone's everyday name; a long one ("Mexican Pacific Standard") becomes "Los Cabos time".
  const named = (zone: string, iso: string, city?: string | null) => {
    let name = zone;
    try {
      const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" }).formatToParts(new Date(iso)).find((p) => p.type === "timeZoneName");
      name = (part?.value ?? zone).replace(/ Time$/, "");
    } catch {}
    if (name.split(" ").length < 3 && !name.includes("/")) return name;
    return `${city || zone.split("/").pop()?.replace(/_/g, " ")} time`;
  };
  const clock = (iso: string | null) => (iso ? `${date(iso)}${time(iso, tz)} ${named(tz, iso)}` : "");
  // Home time first, then the airport's own when it's in another zone: "9:20 PM Pacific (12:20 AM Eastern)".
  const both = (iso: string, at: Pick<FlightAirport, "timezone" | "city"> | null) => {
    const there = at?.timezone;
    if (!there || named(there, iso) === named(tz, iso)) return clock(iso);
    try {
      const other = dayOf(iso, there) === dayOf(iso, tz) ? "" : `${dayOf(iso, there)}, `;
      return `${clock(iso)} (${other}${time(iso, there)} ${named(there, iso, at.city)})`;
    } catch {
      return clock(iso); // a zone this iPad doesn't know: home time alone
    }
  };
  const [error, setError] = useState("");
  const pill = { background: theme.panel, borderColor: theme.line, color: theme.ink };

  const send = async (method: "PUT" | "DELETE") => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/display/flight", {
        method,
        headers: method === "PUT" ? { "Content-Type": "application/json" } : undefined,
        body: method === "PUT" ? JSON.stringify({ flight: text }) : undefined,
        cache: "no-store",
      });
      if (res.ok) {
        setEditing(false);
        setText("");
        onChanged();
      } else {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? (res.status === 429 ? "Too many tries; wait a minute." : "Couldn't save that; try again."));
      }
    } catch {
      setError("Couldn't reach Oma; try again.");
    }
    setBusy(false);
  };

  const form = (
    <form
      className="mt-3 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && !busy) void send("PUT");
      }}
    >
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Flight or tail, like EJA629 or N629QS"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        maxLength={20}
        className="h-12 min-w-0 flex-1 rounded-xl border px-3 text-[18px]"
        style={{ borderColor: theme.line, background: theme.bg, color: theme.ink }}
      />
      <button type="submit" disabled={!text.trim() || busy} className="h-12 rounded-xl px-5 text-[17px] font-bold text-white disabled:opacity-50" style={{ background: GLOW }}>
        Save
      </button>
    </form>
  );

  const row = (label: string, value: string) => (
    <div className="flex justify-between border-b py-2 text-[17px]" style={{ borderColor: theme.line }}>
      <span style={{ color: theme.muted }}>{label}</span>
      <span className="font-bold">{value}</span>
    </div>
  );

  const seen = live?.found ? live : null;
  const waiting = !!route?.origin && !route.departed_at && !route.landed;
  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/40 p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={demoName("Cam's flight")} className="max-h-[92vh] w-[min(560px,94vw)] overflow-y-auto rounded-2xl border p-5 shadow-2xl" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-[22px] font-bold">{demoName("Cam's flight")}{callsign ? ` ${callsign}` : ""}</h2>
          <CloseX onClose={onClose} className="" style={pill} />
        </div>
        {!callsign || editing ? (
          <>
            <p className="text-[17px]">{callsign ? "Type the new flight number." : "No flight yet today."}</p>
            {form}
            <p className="mt-2 text-[15px]" style={{ color: theme.muted }}>
              Or text Oma &ldquo;flying EJA917&rdquo; and answer YES.
            </p>
          </>
        ) : (
          <>
            {!live ? (
              <p className="text-[17px]">Looking for the plane…</p>
            ) : seen ? (
              <>
                <p className="mb-2 text-[19px] font-bold" style={{ color: seen.airborne ? GLOW : theme.ink }}>
                  {seen.airborne ? "In the air" : "On the ground"}
                  <span className="ml-2 text-[15px] font-normal" style={{ color: theme.muted }}>{live?.reachable === false ? `estimating · last seen ${clock(seen.seen_at)}` : `seen ${ago(seen.seen_at)}`}</span>
                </p>
                {seen.airborne && seen.altitude_ft !== null && row("Height", `${seen.altitude_ft.toLocaleString("en-US")} ft`)}
                {seen.speed_kt !== null && row("Speed", `${seen.speed_kt} kt (${Math.round(seen.speed_kt * 1.15078)} mph)`)}
                {seen.airborne && seen.heading !== null && (
                  <div className="flex items-center justify-between border-b py-2 text-[17px]" style={{ borderColor: theme.line }}>
                    <span style={{ color: theme.muted }}>Heading</span>
                    <span className="flex items-center gap-2 font-bold">
                      <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" style={{ transform: `rotate(${seen.heading}deg)`, color: GLOW }}>
                        <path d="M12 2 19 21 12 17 5 21z" fill="currentColor" />
                      </svg>
                      {COMPASS[Math.round(seen.heading / 45) % 8]} ({seen.heading}°)
                    </span>
                  </div>
                )}
                {seen.latitude !== null && seen.longitude !== null && (
                  <div className="flex items-center justify-between border-b py-2 text-[17px]" style={{ borderColor: theme.line }}>
                    <span style={{ color: theme.muted }}>Position</span>
                    <a
                      href={`https://maps.apple.com/?ll=${seen.latitude},${seen.longitude}&q=${encodeURIComponent(callsign)}&z=7`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold underline"
                    >
                      {Math.abs(seen.latitude).toFixed(2)}°{seen.latitude >= 0 ? "N" : "S"}, {Math.abs(seen.longitude).toFixed(2)}°{seen.longitude >= 0 ? "E" : "W"} · map
                    </a>
                  </div>
                )}
              </>
            ) : (
              <p className="text-[19px] font-bold">
                {waiting ? "Not in the air yet" : route?.departed_at && !route.landed ? "Not seen right now" : "Not in the air right now"}
                {!route?.landed && !!live.tried?.length && (
                  <span className="block text-[15px] font-normal" style={{ color: theme.muted }}>Looked for {live.tried.join(" and ")}</span>
                )}
                {route?.landed && route.eta ? (
                  <span className="ml-2 text-[15px] font-normal" style={{ color: theme.muted }}>Landed {both(route.eta, route.destination)}</span>
                ) : waiting && route?.leaves_at ? (
                  <span className="ml-2 text-[15px] font-normal" style={{ color: theme.muted }}>Leaves {both(route.leaves_at, route.origin)}</span>
                ) : null}
              </p>
            )}
            {route?.origin && route.destination && (
              <div className="mt-3">
                <Globe route={route} live={seen} />
                <p className="text-[19px] font-bold">
                  {route.origin.code} → {route.destination.code}
                  <span className="ml-2 text-[15px] font-normal" style={{ color: theme.muted }}>{route.origin.city} to {route.destination.city}</span>
                </p>
                {route.percent !== null && (
                  <div className="mt-2 h-3 w-full overflow-hidden rounded-full" style={{ background: theme.line }} aria-label={`${route.percent}% of the way`}>
                    <div className="h-full rounded-full" style={{ width: `${route.percent}%`, background: GLOW }} />
                  </div>
                )}
                {seen && !route.departed_at && route.leaves_at && row("Leaves", both(route.leaves_at, route.origin))}
                {route.departed_at && row("Took off", both(route.departed_at, route.origin))}
                {route.eta && row(route.landed ? "Landed" : route.estimated ? "Lands (estimated)" : "Lands", both(route.eta, route.destination))}
                {route.percent !== null && row("Done", `${route.percent}%${route.estimated ? " (estimated)" : ""}`)}
              </div>
            )}
            {route?.landed && route.next_leg && routeFor === callsign && (
              <div className="flex items-center gap-2 border-b py-2 text-[17px]" style={{ borderColor: theme.line }}>
                <span className="flex-1">
                  <span style={{ color: theme.muted }}>This plane next: </span>
                  <span className="font-bold">
                    {route.next_leg.origin} to {route.next_leg.destination}, {both(route.next_leg.leaves_at, { timezone: route.next_leg.timezone, city: "" })}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label="Remove this plane's next flight"
                  onClick={() => {
                    const id = route.next_leg?.id;
                    setRoute({ ...route, next_leg: null });
                    void fetch("/display/flight/next", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) })
                      .catch(() => {})
                      .finally(() => setAsks((n) => n + 1));
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[15px]"
                  style={{ borderColor: theme.line, color: theme.muted }}
                >
                  ✕
                </button>
              </div>
            )}
            <p className="mt-3 text-[15px]" style={{ color: theme.muted }}>
              {route ? `FlightAware: ${route.status}` : "FlightAware: checking…"}
              {route?.updated_at ? ` · updated ${clock(route.updated_at)}` : ""}
              {route?.note ? ` · ${route.note}` : ""}
            </p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setEditing(true)} className="h-11 rounded-full border px-4 text-[16px] font-bold" style={pill}>
                Change flight
              </button>
              <button type="button" disabled={busy} onClick={() => void send("DELETE")} className="h-11 rounded-full border px-4 text-[16px] font-bold disabled:opacity-50" style={pill}>
                No flight today
              </button>
            </div>
          </>
        )}
        {error && <p className="mt-2 text-[15px] font-bold text-red-600">{error}</p>}
      </div>
    </div>
  );
}
