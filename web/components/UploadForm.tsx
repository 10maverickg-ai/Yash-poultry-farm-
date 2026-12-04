"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { uploadAndExtractDailyProduction } from "@/app/upload/actions";
import { compressImageForUpload, UnsupportedPhotoFormatError } from "@/lib/compressImage";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

// Matches next.config.ts's serverActions.bodySizeLimit, with headroom for
// the rest of the form fields and multipart overhead — if a photo is still
// this large after compression (a very unusual original, or a format
// compression couldn't touch), the selection is rejected before it can ever
// be submitted, rather than letting the platform reject the request with a
// raw "Body exceeded"-style error.
const MAX_UPLOAD_BYTES = 7 * 1024 * 1024;

/** `farmLabel` is the farm the photo is saved to ("Anil farm"); the result names it (V22). */
export function UploadForm({ farmLabel }: { farmLabel: string }) {
  const [result, formAction, pending] = useActionState(
    uploadAndExtractDailyProduction,
    null
  );
  const [compressing, setCompressing] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  // Compresses the photo the moment it's picked, then replaces the file
  // input's own file with the compressed one via the standard DataTransfer
  // technique — the form itself still submits normally via
  // action={formAction}, exactly like every other form in this app; nothing
  // about the submit path changes, only what file is sitting in the input
  // by the time the user taps the button.
  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setClientError(null);
    const input = e.currentTarget;
    const original = input.files?.[0];
    if (!original) return;

    setCompressing(true);
    try {
      const compressed = await compressImageForUpload(original);
      if (compressed.size > MAX_UPLOAD_BYTES) {
        setClientError(
          "That photo is too large to upload — please try taking it again, or use a lower camera resolution."
        );
        input.value = "";
        return;
      }
      if (compressed !== original) {
        const dt = new DataTransfer();
        dt.items.add(compressed);
        input.files = dt.files;
      }
    } catch (err) {
      // A format the extraction API could never read anyway (HEIC most
      // commonly — see lib/compressImage.ts) and that this browser also
      // couldn't convert to JPEG — caught here, before a photo that can
      // only ever fail is even submitted, with a message that actually
      // names the problem instead of a generic "something went wrong
      // reading this photo" after a full, pointless extraction round-trip.
      setClientError(
        err instanceof UnsupportedPhotoFormatError
          ? err.message
          : "Couldn't read that photo — please try a different one."
      );
      input.value = "";
    } finally {
      setCompressing(false);
    }
  }

  const isBusy = compressing || pending;
  const shownError = clientError ?? result?.error;

  return (
    <>
      <form action={formAction} className="stack card">
        {shownError && <div className="error-banner">{shownError}</div>}
        {result?.technicalDetail && (
          <p className="muted" style={{ margin: 0 }}>
            Technical detail (for reporting this): {result.technicalDetail}
          </p>
        )}
        <label className="field">
          <span>
            Date on the page <span className="hint">(if the page says a different date I will stop and ask before saving)</span>
          </span>
          <input type="date" name="date" defaultValue={todayISO()} required />
        </label>
        <label className="check-line">
          <input type="checkbox" name="replace_ok" value="1" />
          <span>Replace the day that is already saved (only tick this if the saved day is wrong)</span>
        </label>
        <label className="field">
          <span>Photo</span>
          {/* No `capture` attribute — that forces the camera only. Plain
              accept="image/*,.heic,.heif" lets iOS/iPadOS Safari offer
              Photo Library, Take Photo, AND Choose File (owner request,
              2026-10-13). The .heic/.heif extensions are listed explicitly
              because some browsers don't map those extensions to an
              image/* MIME type on their own. */}
          <input
            type="file"
            name="photo"
            accept="image/*,.heic,.heif"
            required
            onChange={handleFileChange}
          />
        </label>
        {result?.dateMismatch && (
          <div className="flag-banner stack">
            <div>
              The page says <b>{result.dateMismatch.page}</b>; you entered <b>{result.dateMismatch.entered}</b>. Which is right?
            </div>
            <div className="actions-bar" style={{ marginBottom: 0 }}>
              <button type="submit" name="force_date" value={result.dateMismatch.page} disabled={isBusy}>
                Use the page date {result.dateMismatch.page}
              </button>
              <button type="submit" name="force_date" value={result.dateMismatch.entered} className="btn-secondary" disabled={isBusy}>
                Use my date {result.dateMismatch.entered}
              </button>
            </div>
          </div>
        )}
        <button type="submit" disabled={isBusy}>
          {compressing ? "Preparing photo…" : pending ? "Reading register…" : "Upload & extract"}
        </button>
      </form>

      {result && !result.error && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>
            {farmLabel}: extracted {result.written.length} flock
            {result.written.length === 1 ? "" : "s"} for {result.date}
          </h2>

          {result.photoUrl && (
            <a href={result.photoUrl} target="_blank" rel="noreferrer">
              View uploaded photo
            </a>
          )}

          {result.pageNotes && (
            <p className="muted" style={{ margin: 0 }}>
              Model notes: {result.pageNotes}
            </p>
          )}

          {result.pageIssue && (
            <div className="flag-banner">
              Page checksum: {result.pageIssue}
            </div>
          )}

          {result.autoCorrections.length > 0 && (
            <div className="saved-banner">
              <strong>
                Auto-corrected {result.autoCorrections.length} value
                {result.autoCorrections.length === 1 ? "" : "s"}
              </strong>
              <ul style={{ margin: "0.4rem 0 0", paddingLeft: "1.2rem" }}>
                {result.autoCorrections.map((c, i) => (
                  <li key={i}>
                    {c.label} {c.field}: {c.from} → {c.to}
                    <br />
                    <span className="muted">{c.note}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.ledgerFeedIssue && (
            <div className="flag-banner">
              {result.ledgerFeedIssue}
            </div>
          )}

          {result.ledgerFeed && result.ledgerFeed.pageNotes && (
            <p className="muted" style={{ margin: 0 }}>
              Ledger/feed model notes: {result.ledgerFeed.pageNotes}
            </p>
          )}

          {result.ledgerFeed &&
            (result.ledgerFeed.eggAutoCorrections.length > 0 || result.ledgerFeed.feedAutoCorrections.length > 0) && (
              <div className="saved-banner">
                <strong>
                  Egg ledger / feed box: auto-corrected{" "}
                  {result.ledgerFeed.eggAutoCorrections.length + result.ledgerFeed.feedAutoCorrections.length} value
                  {result.ledgerFeed.eggAutoCorrections.length + result.ledgerFeed.feedAutoCorrections.length === 1 ? "" : "s"}
                </strong>
                <ul style={{ margin: "0.4rem 0 0", paddingLeft: "1.2rem" }}>
                  {result.ledgerFeed.eggAutoCorrections.map((c, i) => (
                    <li key={`egg-${i}`}>
                      {c.section} ledger
                      <br />
                      <span className="muted">{c.note}</span>
                    </li>
                  ))}
                  {result.ledgerFeed.feedAutoCorrections.map((c, i) => (
                    <li key={`feed-${i}`}>
                      {c.flockGroup} feed box
                      <br />
                      <span className="muted">{c.note}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

          {result.ledgerFeed && (result.ledgerFeed.eggFlags.length > 0 || result.ledgerFeed.feedFlags.length > 0) && (
            <div className="flag-banner">
              {result.ledgerFeed.eggFlags.map((f, i) => (
                <div key={`egg-${i}`}>{f.section} ledger: {f.flagReason}</div>
              ))}
              {result.ledgerFeed.feedFlags.map((f, i) => (
                <div key={`feed-${i}`}>{f.flockGroup} feed box: {f.flagReason}</div>
              ))}
            </div>
          )}

          {result.written.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Label</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.written.map((w) => (
                    <tr key={w.label}>
                      <td>{w.label}</td>
                      <td>
                        {w.flagged ? (
                          <span className="badge badge-flagged" title={w.flagReason ?? ""}>
                            flagged{w.autoRechecked ? " (auto-rechecked)" : ""}
                          </span>
                        ) : w.autoRechecked ? (
                          "saved clean (auto-rechecked)"
                        ) : (
                          "saved clean"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {result.unresolved.length > 0 && (
            <div className="error-banner">
              Could not match {result.unresolved.length === 1 ? "this label" : "these labels"} to
              any flock active on {result.date}: <strong>{result.unresolved.join(", ")}</strong>.
              The numbers were saved — nothing was lost — but need you to pick the
              right flock.{" "}
              <Link href="/flagged">Resolve on the Flagged page</Link>.
            </div>
          )}

          <div className="actions-bar" style={{ marginBottom: 0 }}>
            <Link href={`/production?date=${result.date}`} className="btn">
              Open Daily Production for {result.date}
            </Link>
            {result.written.some((w) => w.flagged) && (
              <Link href="/flagged" className="btn btn-secondary">
                Review flagged records
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}
