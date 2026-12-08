/** Best-effort E.164 normalization for US/CA (+1) and MX (+52). Returns null if empty/invalid. */
export function normalizePhone(raw: string | null | undefined, country = "US"): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;
  const digits = s.replace(/\D/g, "");
  if (s.startsWith("+")) return digits.length >= 8 ? `+${digits}` : null;
  if (country === "MX") {
    if (digits.length === 10) return `+52${digits}`;
    if (digits.length === 12 && digits.startsWith("52")) return `+${digits}`;
  }
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

export function formatPhone(e164: string | null | undefined) {
  if (!e164) return "";
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}
