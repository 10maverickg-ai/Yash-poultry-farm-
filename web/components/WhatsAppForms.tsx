"use client";

// V21: the two forms on Settings → WhatsApp alerts that answer on the same screen: add / change a person, and the test message.
// The full number is never sent to the screen: a changed person's form shows only "•••• 1234" and an empty number box.
import { startTransition, useActionState, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { FormState } from "@/app/settings/whatsapp/actions";

type Action = (prev: FormState | null, form: FormData) => Promise<FormState>;

function Answer({ state }: { state: FormState | null }) {
  if (!state) return null;
  return (
    <div className={state.ok ? "saved-banner" : "error-banner"} role="status" aria-live="polite" style={{ margin: 0 }}>
      {state.message}
    </div>
  );
}

export function RecipientForm({ action, person }: { action: Action; person?: { id: number; name: string; language: string; active: boolean; masked: string } }) {
  const router = useRouter();
  // the boxes keep what was typed when a save is refused (a form action alone would empty them)
  const [name, setName] = useState(person?.name ?? "");
  const [phone, setPhone] = useState("");
  const [language, setLanguage] = useState(person?.language ?? "both");
  const [active, setActive] = useState(person ? person.active : true);
  const [state, run, pending] = useActionState<FormState | null, FormData>(async (prev, form) => {
    const r = await action(prev, form);
    if (r.ok) {
      setPhone("");
      if (!person) { setName(""); setLanguage("both"); setActive(true); }
    }
    return r;
  }, null);
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  const key = person ? `p${person.id}` : "new";
  // submitted by hand (not <form action>): React empties a form after an action, which would lose a refused number
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => run(fd));
  };
  return (
    <form onSubmit={submit} className="stack wa-form">
      {person && <input type="hidden" name="id" value={person.id} />}
      <label className="field">
        <span>Name</span>
        <input name="name" id={`${key}-name`} value={name} onChange={(e) => setName(e.target.value)} placeholder="for example Papa" maxLength={60} required autoComplete="off" />
      </label>
      <label className="field">
        <span>
          WhatsApp number <span className="hint">with the country code, e.g. +91 and the 10 digits{person ? ` · now ${person.masked}; leave empty to keep it` : ""}</span>
        </span>
        <input name="phone" id={`${key}-phone`} type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={person ? "leave empty to keep the number" : "+91 …"} required={!person} />
      </label>
      <label className="field">
        <span>Language of the messages</span>
        <select name="language" id={`${key}-lang`} value={language} onChange={(e) => setLanguage(e.target.value)}>
          <option value="both">Both (English, then Hindi)</option>
          <option value="en">English</option>
          <option value="hi">Hindi</option>
        </select>
      </label>
      <label>
        <input type="checkbox" name="active" checked={active} onChange={(e) => setActive(e.target.checked)} /> Gets the alerts
      </label>
      <button type="submit" disabled={pending}>{pending ? "Saving…" : person ? "Save changes" : "Add this person"}</button>
      <Answer state={state} />
    </form>
  );
}

export function TestSendForm({ action, people, ready }: { action: Action; people: { id: number; label: string }[]; ready: boolean }) {
  const router = useRouter();
  const [state, run, pending] = useActionState<FormState | null, FormData>(action, null);
  useEffect(() => {
    if (state) router.refresh(); // the delivery list below shows the test too
  }, [state, router]);
  return (
    <form action={run} className="stack wa-form">
      <label className="field">
        <span>Send to</span>
        <select name="recipient" defaultValue={people[0]?.id ?? ""} disabled={!people.length}>
          {people.length === 0 && <option value="">add a person first</option>}
          {people.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={pending || !people.length}>{pending ? "Sending… (up to 15 seconds)" : "Send a test message"}</button>
      {!ready && !state && <p className="muted an-tiny" style={{ margin: 0 }}>The test will say what is missing: the token and the phone number id are not in Vercel yet.</p>}
      <Answer state={state} />
    </form>
  );
}
