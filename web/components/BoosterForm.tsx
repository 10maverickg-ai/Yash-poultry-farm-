"use client";

// V23 B2: "Booster / top dressing given". One short form, four steps, big tap targets: what (the names this farm already uses,
// or "Other" and type it), which flocks (whole farm, or tick flocks), the date (today unless changed), a note. No cost, no
// quantity. The answer names the farm. After a save the form starts again empty.
import { startTransition, useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { removeBooster, saveBooster, type BoosterAnswer } from "@/app/medicines/booster/actions";
import type { BoosterEntry, PickName } from "@/lib/medicines/boosterLines";

export interface TickFlock { id: string; label: string; shed: string | null; young: boolean }

const KIND_WORDS = { vaccine: "booster (vaccine)", medicine: "top dressing (medicine)" } as const;

export function BoosterForm({ names, flocks, today, editing, farmShort }: { names: PickName[]; flocks: TickFlock[]; today: string; editing: BoosterEntry | null; farmShort: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<BoosterAnswer | null, FormData>(saveBooster, null);
  useEffect(() => {
    // after saving a change, leave the "changing" screen. Only for the entry just changed (an earlier answer must not throw
    // the owner out of an Edit opened after it). The address is checked, not `editing`: the changed entry is hidden by the
    // save, so the page comes back with `editing` already empty.
    // A new save also clears an old "… removed from the list" line (?removed=) so it does not linger next to the new answer.
    const here = new URLSearchParams(window.location.search);
    if (state?.ok && ((state.replaced && here.get("edit") === state.replaced) || (!here.has("edit") && here.has("removed")))) router.replace("/medicines/booster", { scroll: false });
  }, [state, router]);
  const fieldsKey = `${editing?.key ?? "new"}-${state?.ok ? state.savedKey : ""}`;
  return (
    <form
      // submitted by hand (not `action=`) so a mistake does not empty what was typed
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="card stack bk-form"
      id="form"
      aria-label={editing ? "Change an entry" : "Booster or top dressing given"}
      aria-busy={pending}
    >
      {editing && (
        <p className="flag-banner" style={{ margin: 0 }}>
          Changing the entry <b>{editing.item}</b> of {editing.date.split("-").reverse().join("-")}. Save keeps the new one; the old one is hidden, not deleted.
        </p>
      )}
      <BoosterFields key={fieldsKey} names={names} flocks={flocks} today={today} editing={editing} />
      <button type="submit" className="btn-big" disabled={pending}>
        {pending ? "Saving…" : editing ? `Save the change (${farmShort})` : `Save (${farmShort})`}
      </button>
      {editing && (
        <button type="button" className="btn-secondary" onClick={() => router.replace("/medicines/booster", { scroll: false })}>
          Cancel the change
        </button>
      )}
      {state && (
        <p className={state.ok ? "saved-banner" : "error-banner"} role="status" aria-live="polite" style={{ margin: 0 }}>
          {state.message}
        </p>
      )}
    </form>
  );
}

function BoosterFields({ names, flocks, today, editing }: { names: PickName[]; flocks: TickFlock[]; today: string; editing: BoosterEntry | null }) {
  const list = [...names];
  if (editing && !list.some((n) => n.name.toLowerCase() === editing.item.toLowerCase() && n.kind === editing.kind)) list.unshift({ name: editing.item, kind: editing.kind });
  const [what, setWhat] = useState(editing ? `${editing.kind}|${list.find((n) => n.name.toLowerCase() === editing.item.toLowerCase() && n.kind === editing.kind)?.name ?? editing.item}` : "");
  const [whole, setWhole] = useState<"" | "1" | "0">(editing ? (editing.wholeFarm ? "1" : "0") : "");
  const ticked = new Set(editing?.flocks.map((f) => f.id) ?? []);
  const shown = [...flocks];
  for (const f of editing?.flocks ?? []) if (!f.id.startsWith("shed:") && !shown.some((x) => x.id === f.id)) shown.push({ id: f.id, label: f.label, shed: null, young: false });

  return (
    <>
      <fieldset className="bk-step">
        <legend>1. What was given?</legend>
        <div className="bk-choices">
          {list.map((n) => {
            const v = `${n.kind}|${n.name}`;
            return (
              <label key={v} className={`bk-choice${what === v ? " on" : ""}`}>
                <input type="radio" name="what" value={v} checked={what === v} onChange={() => setWhat(v)} required />
                <span><b>{n.name}</b> <span className="bk-kind">{KIND_WORDS[n.kind]}</span></span>
              </label>
            );
          })}
          <label className={`bk-choice${what === "__other" ? " on" : ""}`}>
            <input type="radio" name="what" value="__other" checked={what === "__other"} onChange={() => setWhat("__other")} />
            <span><b>Other:</b> type the name</span>
          </label>
        </div>
        {what === "__other" && (
          <div className="stack" style={{ gap: "0.5rem", marginTop: "0.6rem" }}>
            <label className="field">
              <span>The name (as on the packet or in the register)</span>
              <input type="text" name="other_name" maxLength={80} required autoComplete="off" />
            </label>
            <div className="bk-two" role="radiogroup" aria-label="What it is">
              <label className="bk-choice"><input type="radio" name="other_kind" value="vaccine" required /> <span>Booster (vaccine)</span></label>
              <label className="bk-choice"><input type="radio" name="other_kind" value="medicine" /> <span>Top dressing (medicine)</span></label>
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="bk-step">
        <legend>2. Which flocks?</legend>
        <div className="bk-two">
          <label className={`bk-choice bk-big${whole === "1" ? " on" : ""}`}>
            <input type="radio" name="whole" value="1" checked={whole === "1"} onChange={() => setWhole("1")} required />
            <span><b>Whole farm</b></span>
          </label>
          <label className={`bk-choice bk-big${whole === "0" ? " on" : ""}`}>
            <input type="radio" name="whole" value="0" checked={whole === "0"} onChange={() => setWhole("0")} />
            <span><b>Tick flocks</b></span>
          </label>
        </div>
        {whole === "0" && (
          <div className="bk-choices" style={{ marginTop: "0.6rem" }}>
            {shown.length === 0 && <p className="muted" style={{ margin: 0 }}>No flock is on the register. Choose Whole farm.</p>}
            {shown.map((f) => (
              <label key={f.id} className="bk-choice bk-tick">
                <input type="checkbox" name="flock_id" value={f.id} defaultChecked={ticked.has(f.id)} />
                <span><b>{f.label}</b>{f.shed ? <span className="bk-kind"> shed {f.shed}</span> : null}{f.young ? <span className="bk-kind"> · chicks / growers</span> : null}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="bk-step">
        <legend>3. Date</legend>
        <label className="field">
          <span>The day it was given <span className="hint">(today unless you change it)</span></span>
          <input type="date" name="date" defaultValue={editing?.date ?? today} max={today} required />
        </label>
      </fieldset>

      <fieldset className="bk-step">
        <legend>4. Note <span className="hint">(if you want)</span></legend>
        <label className="field">
          <input type="text" name="note" aria-label="Note" maxLength={200} defaultValue={editing?.note ?? ""} placeholder="for example: in water, morning" autoComplete="off" />
        </label>
      </fieldset>
      {editing && <input type="hidden" name="replace" value={editing.key} />}
    </>
  );
}

/** "Remove (entered by mistake)": asks once, then hides the entry (never deletes it). */
export function BoosterRemove({ entryKey, item }: { entryKey: string; item: string }) {
  const [ask, setAsk] = useState(false);
  const [state, action, pending] = useActionState<BoosterAnswer | null, FormData>(removeBooster.bind(null, entryKey), null);
  return (
    <div className="bk-remove">
      {!ask ? (
        <button type="button" className="btn-secondary bk-small" onClick={() => setAsk(true)}>Remove (entered by mistake)</button>
      ) : (
        <form action={action} className="bk-ask">
          <span>Remove <b>{item}</b> from the list?</span>
          <button type="submit" className="bk-small btn-danger" disabled={pending}>{pending ? "Removing…" : "Yes, remove"}</button>
          <button type="button" className="btn-secondary bk-small" onClick={() => setAsk(false)}>Keep it</button>
        </form>
      )}
      {state && !state.ok && <p className="error-banner" role="status" style={{ margin: "0.4rem 0 0" }}>{state.message}</p>}
    </div>
  );
}
