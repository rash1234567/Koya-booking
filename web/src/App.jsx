import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, getKey, setKey } from "./api.js";
import { fmtFull, slotLabel } from "./format.js";

function Message({ kind, text }) {
  if (!text) return null;
  return <div className={`msg ${kind}`}>{text}</div>;
}

function BookingDetails({ booking, slotsById, title }) {
  if (!booking) return null;
  const s = slotsById[booking.slot_id];
  const rows = [
    ["Booking id", booking.id],
    ["Slot", s ? `${slotLabel(s)} with ${s.provider}` : booking.slot_id],
    ["Name", booking.name],
    ["Email", booking.email],
    ["Status", booking.status],
    ["Booked at", fmtFull.format(new Date(booking.created_at))],
  ];
  return (
    <div className="confirm">
      <strong>{title}</strong>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: "contents" }}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function demoSlots() {
  const providers = ["Dr Ade", "Dr Bello", "Dr Chika"];
  const slots = [];
  const base = new Date();
  base.setUTCHours(0, 0, 0, 0);
  let n = 1;
  for (let d = 1; d <= 3; d++) {
    for (const [pi, p] of providers.entries()) {
      for (const h of [9, 10, 11, 14]) {
        const start = new Date(base);
        start.setUTCDate(base.getUTCDate() + d);
        start.setUTCHours(h, pi * 15, 0, 0);
        const end = new Date(start.getTime() + 30 * 60 * 1000);
        const iso = (t) => t.toISOString().replace(".000Z", "Z");
        slots.push({
          id: "s" + n++,
          provider: p,
          start: iso(start),
          end: iso(end),
        });
      }
    }
  }
  return slots;
}

export default function App() {
  const [apiKey, setApiKey] = useState(() => getKey());
  const [provider, setProvider] = useState("");
  const [providers, setProviders] = useState([]);
  const [slots, setSlots] = useState([]);
  const [selected, setSelected] = useState(null);
  const [slotsMsg, setSlotsMsg] = useState(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [bookMsg, setBookMsg] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [lookupId, setLookupId] = useState("");
  const [lookupMsg, setLookupMsg] = useState(null);
  const [lookupResult, setLookupResult] = useState(null);
  const [mineEmail, setMineEmail] = useState("");
  const [mineMsg, setMineMsg] = useState(null);
  const [mineBookings, setMineBookings] = useState([]);
  const [mineCursor, setMineCursor] = useState(null);
  const [seedMsg, setSeedMsg] = useState(null);
  const pendingRef = useRef(null);

  const slotsById = useMemo(() => {
    const map = {};
    for (const s of slots) map[s.id] = s;
    return map;
  }, [slots]);

  const selectedSlot = selected ? slotsById[selected] : null;

  const loadSlots = useCallback(async (providerFilter = provider) => {
    setSlotsMsg(null);
    try {
      const all = await api("/slots");
      const data = providerFilter
        ? await api("/slots?provider=" + encodeURIComponent(providerFilter))
        : all;
      const names = [...new Set(all.slots.map((s) => s.provider))].sort();
      setProviders(names);
      if (providerFilter && !names.includes(providerFilter)) {
        setProvider("");
      }
      setSlots(data.slots);
      setSelected((prev) => {
        if (prev && !data.slots.some((s) => s.id === prev)) return null;
        return prev;
      });
      if (!data.slots.length) {
        setSlotsMsg({
          kind: "bad",
          text: "No slots yet. An admin can load demo slots at the bottom of the page.",
        });
      }
    } catch (e) {
      setSlots([]);
      setSlotsMsg({ kind: "bad", text: e.message });
    }
  }, [provider]);

  useEffect(() => {
    loadSlots();
  }, [loadSlots]);

  function saveKey() {
    const v = apiKey.trim();
    setKey(v);
    setApiKey(v);
    loadSlots();
  }

  const now = Date.now();
  let openCount = 0;
  for (const s of slots) {
    const started = new Date(s.start).getTime() <= now;
    if (s.available && !started) openCount++;
  }

  async function onBook(ev) {
    ev.preventDefault();
    if (!selected) return;
    setBookMsg(null);
    const body = JSON.stringify({
      slot_id: selected,
      name,
      email,
    });
    if (!pendingRef.current || pendingRef.current.body !== body) {
      pendingRef.current = { body, key: crypto.randomUUID() };
    }
    setBookingBusy(true);
    try {
      const b = await api("/bookings", {
        method: "POST",
        body,
        headers: { "Idempotency-Key": pendingRef.current.key },
      });
      pendingRef.current = null;
      setConfirmation(b);
      setBookMsg({
        kind: "ok",
        text: "You're booked. Keep your booking id.",
      });
      setSelected(null);
      setMineEmail(b.email);
      await loadSlots();
    } catch (e) {
      if (e.status && e.status !== 429) pendingRef.current = null;
      setBookMsg({
        kind: "bad",
        text: e.message || "Network error, press Book again to retry safely.",
      });
    } finally {
      setBookingBusy(false);
    }
  }

  async function onLookup(ev) {
    ev.preventDefault();
    setLookupMsg(null);
    setLookupResult(null);
    try {
      const b = await api(
        "/bookings/" + encodeURIComponent(lookupId.trim()),
      );
      setLookupResult(b);
    } catch (e) {
      setLookupMsg({ kind: "bad", text: e.message });
    }
  }

  async function loadMine(fresh) {
    setMineMsg(null);
    const cursor = fresh ? null : mineCursor;
    if (fresh) {
      setMineBookings([]);
      setMineCursor(null);
    }
    let url =
      "/bookings?limit=5&email=" +
      encodeURIComponent(mineEmail.trim());
    if (cursor) url += "&cursor=" + encodeURIComponent(cursor);
    try {
      const data = await api(url);
      setMineBookings((prev) =>
        fresh ? data.bookings : [...prev, ...data.bookings],
      );
      setMineCursor(data.next_cursor || null);
      if (fresh && !data.bookings.length) {
        setMineMsg({ kind: "bad", text: "No bookings for that email." });
      }
    } catch (e) {
      setMineMsg({ kind: "bad", text: e.message });
    }
  }

  async function cancelBooking(id) {
    try {
      const c = await api("/bookings/" + encodeURIComponent(id), {
        method: "DELETE",
      });
      setMineBookings((prev) => prev.map((b) => (b.id === id ? c : b)));
      loadSlots();
    } catch (e) {
      setMineMsg({ kind: "bad", text: e.message });
    }
  }

  async function onSeed() {
    if (!confirm("This deletes every booking. Continue?")) return;
    setSeedMsg(null);
    try {
      const slotsPayload = demoSlots();
      await api("/reset", {
        method: "POST",
        body: JSON.stringify({ slots: slotsPayload }),
      });
      setSeedMsg({
        kind: "ok",
        text: `Loaded ${slotsPayload.length} slots.`,
      });
      setSelected(null);
      setConfirmation(null);
      setMineBookings([]);
      setMineCursor(null);
      loadSlots();
    } catch (e) {
      setSeedMsg({ kind: "bad", text: e.message });
    }
  }

  return (
    <>
      <header>
        <div className="wrap">
          <h1>Clinic Booking</h1>
          <div className="row" style={{ flex: "1 1 300px", maxWidth: 420 }}>
            <input
              type="password"
              placeholder="API key"
              autoComplete="off"
              aria-label="API key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <button type="button" className="ghost" onClick={saveKey}>
              Save key
            </button>
          </div>
        </div>
      </header>

      <main className="wrap">
        <section className="card">
          <h2>1. Pick a slot</h2>
          <div className="row" style={{ marginBottom: 12 }}>
            <select
              aria-label="Provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            >
              <option value="">All providers</option>
              {providers.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="ghost"
              onClick={() => loadSlots()}
            >
              Refresh
            </button>
            <span className="muted">
              {slots.length ? `${openCount} of ${slots.length} available` : ""}
            </span>
          </div>
          <div className="slots">
            {slots.map((s) => {
              const started = new Date(s.start).getTime() <= now;
              const bookable = s.available && !started;
              return (
                <div
                  key={s.id}
                  className={
                    "slot" +
                    (bookable ? "" : " taken") +
                    (selected === s.id ? " selected" : "")
                  }
                >
                  <div className="when">{slotLabel(s)}</div>
                  <div className="who">{s.provider}</div>
                  <button
                    type="button"
                    disabled={!bookable}
                    className={selected === s.id ? "" : "ghost"}
                    onClick={() => setSelected(s.id)}
                  >
                    {bookable ? "Select" : started ? "Started" : "Booked"}
                  </button>
                </div>
              );
            })}
          </div>
          <Message kind={slotsMsg?.kind} text={slotsMsg?.text} />
        </section>

        <section className="card">
          <h2>2. Book it</h2>
          <form onSubmit={onBook}>
            <p className="muted">
              {selectedSlot
                ? `Selected: ${slotLabel(selectedSlot)} with ${selectedSlot.provider}`
                : "No slot selected yet."}
            </p>
            <div className="row">
              <input
                placeholder="Full name"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <input
                type="email"
                placeholder="Email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button
                type="submit"
                disabled={!selectedSlot || bookingBusy}
              >
                Book
              </button>
            </div>
          </form>
          <Message kind={bookMsg?.kind} text={bookMsg?.text} />
          <BookingDetails
            booking={confirmation}
            slotsById={slotsById}
            title="Booking confirmed"
          />
        </section>

        <section className="card">
          <h2>Look up a booking</h2>
          <form className="row" onSubmit={onLookup}>
            <input
              placeholder="Booking id, e.g. bk_..."
              required
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
            />
            <button type="submit">Look up</button>
          </form>
          <Message kind={lookupMsg?.kind} text={lookupMsg?.text} />
          <BookingDetails
            booking={lookupResult}
            slotsById={slotsById}
            title="Booking"
          />
        </section>

        <section className="card">
          <h2>My bookings</h2>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              loadMine(true);
            }}
          >
            <input
              type="email"
              placeholder="Email"
              required
              value={mineEmail}
              onChange={(e) => setMineEmail(e.target.value)}
            />
            <button type="submit">Show</button>
          </form>
          <Message kind={mineMsg?.kind} text={mineMsg?.text} />
          {mineBookings.length > 0 && (
            <div className="scroll">
              <table style={{ marginTop: 12 }}>
                <thead>
                  <tr>
                    <th>Slot</th>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Booked</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {mineBookings.map((b) => {
                    const s = slotsById[b.slot_id];
                    return (
                      <tr key={b.id}>
                        <td>
                          {s
                            ? `${slotLabel(s)} · ${s.provider}`
                            : b.slot_id}
                        </td>
                        <td>{b.name}</td>
                        <td>
                          <span className={`pill ${b.status}`}>
                            {b.status}
                          </span>
                        </td>
                        <td>
                          {fmtFull.format(new Date(b.created_at))}
                        </td>
                        <td>
                          {b.status === "confirmed" && (
                            <button
                              type="button"
                              className="danger"
                              onClick={() => cancelBooking(b.id)}
                            >
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {mineCursor && (
            <button
              type="button"
              className="ghost"
              style={{ marginTop: 12 }}
              onClick={() => loadMine(false)}
            >
              Load more
            </button>
          )}
        </section>

        <section className="card">
          <details>
            <summary>Admin: load demo slots</summary>
            <p className="muted">
              Calls <code>POST /reset</code>: deletes <strong>every</strong>{" "}
              booking and replaces all slots with a fresh set over the next 3
              days.
            </p>
            <button type="button" className="danger" onClick={onSeed}>
              Reset with demo slots
            </button>
            <Message kind={seedMsg?.kind} text={seedMsg?.text} />
          </details>
        </section>
      </main>
    </>
  );
}
