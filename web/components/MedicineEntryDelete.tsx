"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import type { LineState } from "@/app/medicines/actions";

export function MedicineEntryDelete({ action, month, count }: { action: (prev: LineState | null, fd: FormData) => Promise<LineState>; month: string; count: number }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<LineState | null, FormData>(action, null);
  // the lists on this page are server-rendered: ask for them again after a save
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  if (state?.deleted) return <div className="saved-banner">{state.message} <a href={`/medicines/older?month=${month}#month`}>Back to the month →</a></div>;
  return (
    <form action={formAction} className="card stack" style={{ borderLeft: "4px solid var(--danger)" }}>
      <h2 style={{ margin: 0 }}>Remove the whole entry ({count} lines, entered by mistake)</h2>
      <p className="muted" style={{ margin: 0 }}>This takes all lines saved together, and their costs, off the month. They are kept, hidden, never deleted.</p>
      {state && !state.ok && <div className="error-banner" role="status">{state.message}</div>}
      <label className="check-line"><input type="checkbox" name="confirm" value="yes" /> <span>Yes, remove the whole entry</span></label>
      <button type="submit" className="btn-secondary" disabled={pending}>Remove</button>
    </form>
  );
}
