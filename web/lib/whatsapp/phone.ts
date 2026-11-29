// V21: a WhatsApp number as typed by the owner → the one form WhatsApp takes: + country code + number, no spaces (E.164).
// Pure. The number is never put in a message, a log or a URL by this code.

export type PhoneCheck = { ok: true; e164: string } | { ok: false; message: string };

export function normalizePhone(input: string): PhoneCheck {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: false, message: "Write the WhatsApp number, starting with + and the country code (for India +91)." };
  if (/[^\d+\s().-]/.test(raw)) return { ok: false, message: "Use only digits, spaces and a + at the start." };
  let s = raw.replace(/[\s().-]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (!s.startsWith("+")) {
    return { ok: false, message: s.length === 10 ? "Add the country code in front: for India write +91 and then the 10 digits." : "Start with + and the country code (for India +91)." };
  }
  if ((s.match(/\+/g) ?? []).length > 1) return { ok: false, message: "Only one + at the start." };
  if (!/^\+[1-9]\d{7,14}$/.test(s)) return { ok: false, message: "This does not look like a full number with its country code (8 to 15 digits after the +)." };
  if (s.startsWith("+91")) {
    const rest = s.slice(3);
    if (rest.startsWith("0")) return { ok: false, message: "After +91 leave out the 0: write +91 and the 10 digits." };
    if (!/^[6-9]\d{9}$/.test(rest)) return { ok: false, message: "An Indian mobile number is +91 and then 10 digits starting with 6, 7, 8 or 9." };
  }
  return { ok: true, e164: s };
}
