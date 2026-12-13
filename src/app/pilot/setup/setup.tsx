"use client";

import { useCallback, useEffect, useState } from "react";

type Member = { id: string; name: string; color: string | null; is_group: boolean };
type Chore = { id: string; text: string; kind: string; people: string[]; weekdays: number };
type State = {
  name: string;
  members: Member[];
  place: string | null;
  chores: Chore[];
  telegram_bot: string;
  payment_status: "paid" | "unpaid" | "cancelled" | null;
  payment_link: string;
  billing_portal_link: string;
};

const PAYMENT: Record<string, string> = {
  paid: "Paid. Thank you!",
  // A new checkout here would start a second subscription; the card is fixed in Stripe's portal.
  unpaid: "The last payment didn't go through; update your card with the link below.",
  cancelled: "Your pilot is cancelled.",
};

const COLORS = ["#1d6b8f", "#c0504d", "#5b8c3a", "#8e5ea2", "#d08a2c", "#2f8f83"];
// Monday first, like the chores' weekday bits.
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const STARTER_CHORES = ["Take out the trash", "Empty the dishwasher", "Feed the pet", "Laundry", "Water the plants", "Tidy the living room"];
const TRIES = ["add milk and eggs", "remind me tomorrow at 8am to call the dentist", "what's tomorrow?"];

async function call<T>(path: string, method = "GET", body?: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/pilot/api/${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) return { ok: true, data: null as T };
    const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!res.ok) return { ok: false, error: json?.error ?? "That didn't work; try again." };
    return { ok: true, data: json as T };
  } catch {
    return { ok: false, error: "Oma isn't reachable right now; try again." };
  }
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h2 className="font-display text-xl font-semibold text-ink">
        <span className="mr-2 text-orange-ink">{n}.</span>
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-[16px] text-char">{children}</div>
    </section>
  );
}

const button = "min-h-11 rounded-lg bg-ink px-4 font-semibold text-white disabled:opacity-50";
const input = "min-h-11 rounded-lg border border-line px-3";

export function Setup() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [starts, setStarts] = useState<Record<string, string>>({});
  const [zip, setZip] = useState("");
  const [chore, setChore] = useState(STARTER_CHORES[0]);
  const [who, setWho] = useState("");
  const [days, setDays] = useState(0);
  const [screen, setScreen] = useState("");

  const load = useCallback(async () => {
    const got = await call<State>("setup");
    if (got.ok) setState(got.data);
    else setError(got.error);
  }, []);
  useEffect(() => {
    void (async () => load())();
  }, [load]);

  const act = async (run: () => Promise<{ ok: boolean; error?: string }>) => {
    setBusy(true);
    setError("");
    const done = await run();
    if (!done.ok) setError(done.error ?? "That didn't work; try again.");
    await load();
    setBusy(false);
  };

  if (!state) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-20 text-center">
        <p role={error ? "alert" : "status"} className="text-[17px] text-char">{error || "Loading your setup…"}</p>
      </div>
    );
  }
  const people = state.members.filter((m) => !m.is_group);
  const nameOf = (id: string) => state.members.find((m) => m.id === id)?.name ?? "someone";
  const chooser = who && people.some((p) => p.id === who) ? who : (people[0]?.id ?? "");

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-10 sm:px-6">
      <header>
        <p className="text-[13px] font-semibold uppercase tracking-wide text-orange-ink">Oma pilot</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-ink">Set up Oma for the {state.name}</h1>
        <p className="mt-2 text-[16px] text-char">Do these in any order and come back any time; this page stays open on this device.</p>
      </header>
      {error && (
        <p role="alert" className="rounded-lg bg-[#fdecea] px-4 py-3 text-[15px] text-[#8a1c13]">
          {error}
        </p>
      )}

      <Section n={1} title="Pay for the pilot">
        <p>{state.payment_status ? PAYMENT[state.payment_status] : "Not paid yet."}</p>
        <p>You pay on Stripe&rsquo;s own page; your card details never reach Oma. It renews monthly. Payments aren&rsquo;t refunded; cancelling stops the next renewal.</p>
        {!state.payment_link ? (
          <p>Payments aren&rsquo;t switched on yet.</p>
        ) : state.payment_status === null || state.payment_status === "cancelled" ? (
          <a className={`${button} inline-flex items-center`} href={state.payment_link} rel="noreferrer noopener">
            Pay on Stripe
          </a>
        ) : null}
        {state.billing_portal_link && state.payment_status && (
          <p>
            <a className="text-orange-ink underline" href={state.billing_portal_link} target="_blank" rel="noreferrer noopener">
              Change your card or cancel
            </a>
          </p>
        )}
      </Section>

      <Section n={2} title="Who's in the family">
        <ul className="space-y-1">
          {people.map((m) => (
            <li key={m.id} className="flex items-center gap-2">
              <span aria-hidden className="inline-block h-4 w-4 rounded-full" style={{ background: m.color ?? "#999" }} />
              {m.name}
            </li>
          ))}
          {!people.length && <li>Nobody yet. Add each person who&rsquo;ll use Oma.</li>}
        </ul>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act(async () => {
              const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles";
              const done = await call("setup/members", "POST", { name, color, time_zone: zone });
              if (done.ok) setName("");
              return done;
            });
          }}
        >
          <label className="sr-only" htmlFor="member-name">Name</label>
          <input id="member-name" className={input} value={name} maxLength={40} placeholder="Name" onChange={(e) => setName(e.target.value)} />
          <span className="flex gap-1" role="radiogroup" aria-label="Colour">
            {COLORS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={`Colour ${c}`} onClick={() => setColor(c)} className="h-9 w-9 rounded-full border-2" style={{ background: c, borderColor: c === color ? "#222" : "transparent" }} />
            ))}
          </span>
          <button className={button} disabled={busy || !name.trim()}>Add</button>
        </form>
      </Section>

      <Section n={3} title="Telegram for each person">
        <p>Each person opens their own Start link on their phone, in Telegram, and taps Start. A link works once, for 7 days. Send /stop to Oma any time to stop her messages.</p>
        {!state.telegram_bot && <p>Telegram isn&rsquo;t switched on yet.</p>}
        <ul className="space-y-2">
          {people.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-24 font-semibold">{m.name}</span>
              {starts[m.id] ? (
                <a className="break-all text-orange-ink underline" href={starts[m.id]} target="_blank" rel="noreferrer noopener">
                  {starts[m.id]}
                </a>
              ) : (
                <button
                  className={button}
                  disabled={busy || !state.telegram_bot}
                  onClick={() =>
                    void act(async () => {
                      const got = await call<{ link: string }>(`setup/members/${m.id}/telegram`, "POST");
                      if (got.ok) setStarts((s) => ({ ...s, [m.id]: got.data.link }));
                      return got;
                    })
                  }
                >
                  Get {m.name}&rsquo;s Start link
                </button>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section n={4} title="Home, for the weather">
        <p>{state.place ? `Home is set to ${state.place}.` : "Your ZIP code puts the local weather on the screen."}</p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act(() => call("setup/home", "PUT", { zip: zip.trim() }));
          }}
        >
          <label className="sr-only" htmlFor="zip">ZIP code</label>
          <input id="zip" className={`${input} w-32`} inputMode="numeric" maxLength={5} placeholder="ZIP" value={zip} onChange={(e) => setZip(e.target.value)} />
          <button className={button} disabled={busy || !/^\d{5}$/.test(zip.trim())}>Save</button>
        </form>
      </Section>

      <Section n={5} title="A few chores">
        <ul className="space-y-1">
          {state.chores.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2">
              <span>
                {c.text}: {c.people.map(nameOf).join(", ")}, {DAYS.filter((_, i) => c.weekdays & (1 << i)).join(" ")}
              </span>
              <button className="text-[14px] text-orange-ink underline" disabled={busy} onClick={() => void act(() => call(`setup/chores/${c.id}`, "DELETE"))}>
                Remove
              </button>
            </li>
          ))}
        </ul>
        {people.length ? (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                const done = await call("setup/chores", "POST", { text: chore, kind: "fixed", people: [chooser], weekdays: days });
                if (done.ok) setDays(0);
                return done;
              });
            }}
          >
            <div className="flex flex-wrap gap-2">
              <label className="sr-only" htmlFor="chore">Chore</label>
              <input id="chore" className={input} list="starter-chores" maxLength={120} value={chore} onChange={(e) => setChore(e.target.value)} />
              <datalist id="starter-chores">
                {STARTER_CHORES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <label className="sr-only" htmlFor="chore-who">Who</label>
              <select id="chore-who" className={input} value={chooser} onChange={(e) => setWho(e.target.value)}>
                {people.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Days">
              {DAYS.map((d, i) => (
                <button key={d} type="button" aria-pressed={!!(days & (1 << i))} onClick={() => setDays((x) => x ^ (1 << i))} className="min-h-11 min-w-12 rounded-lg border border-line px-2" style={days & (1 << i) ? { background: "#222", color: "#fff" } : undefined}>
                  {d}
                </button>
              ))}
            </div>
            <button className={button} disabled={busy || !chore.trim() || !days}>Add chore</button>
          </form>
        ) : (
          <p>Add people first.</p>
        )}
      </Section>

      <Section n={6} title="The counter iPad">
        <p>On the iPad, open this site&rsquo;s /display page in Safari, then type the pairing code. A code works once, for 30 minutes. A short tour shows the first time.</p>
        {screen ? (
          <p className="font-mono text-3xl font-bold tracking-widest text-ink" aria-live="polite">{screen}</p>
        ) : (
          <button
            className={button}
            disabled={busy}
            onClick={() =>
              void act(async () => {
                const got = await call<{ code: string }>("setup/screen", "POST");
                if (got.ok) setScreen(got.data.code);
                return got;
              })
            }
          >
            Get a pairing code
          </button>
        )}
      </Section>

      <Section n={7} title="Try Oma">
        <p>Once your Telegram is linked, text Oma like you&rsquo;d text a person. Try:</p>
        <ul className="list-disc space-y-1 pl-6">
          {TRIES.map((t) => (
            <li key={t}>&ldquo;{t}&rdquo;</li>
          ))}
        </ul>
        <p>She sends the morning summary at 7 AM. She never contacts, books or pays anyone for you.</p>
      </Section>
    </div>
  );
}
