/* One description of a form field drives both the form on screen and the checks on the server. */
export type Option = { value: string | number; label: string; color?: string | null };
export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "decimal"
  | "money"
  | "select"
  | "multi"
  | "toggle"
  | "date"
  | "image"
  | "color"
  | "email"
  | "url"
  | "tel"
  | "password"
  | "lines";
export type Field = {
  name: string;
  label: string;
  type: FieldType;
  options?: Option[];
  required?: boolean;
  hint?: string;
  placeholder?: string;
  section?: string;
  wide?: boolean;
  min?: number;
  max?: number;
  /** only show (and only save) this field when another one has a certain value */
  when?: { name: string; is: unknown };
};
export type Values = Record<string, any>;
export class UserError extends Error {}

/** Sends a form only the values it shows. Anything else in the record would be readable in the page code. */
export const only = (fields: Field[], values: Values): Values => Object.fromEntries(fields.map((f) => [f.name, values[f.name]]));

const linkOk = (v: string) => {
  try {
    return ["http:", "https:"].includes(new URL(v).protocol);
  } catch {
    return false;
  }
};
export const FILE_URL = /^\/files\/[a-z0-9-]+\.(webp|jpg|png)$/;

export function parseFields(fields: Field[], raw: Values): Values {
  const out: Values = {};
  for (const f of fields) {
    if (f.when && raw[f.when.name] !== f.when.is) continue;
    const v = raw?.[f.name];
    const empty = v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
    if (f.required && empty) throw new UserError(`Please fill in "${f.label}".`);
    const s = typeof v === "string" ? v.trim() : v;
    if (f.required && s === "") throw new UserError(`Please fill in "${f.label}".`);
    switch (f.type) {
      case "text":
      case "tel":
      case "password":
      case "textarea": {
        const text = empty ? "" : String(s);
        const max = f.max ?? (f.type === "textarea" ? 6000 : 300);
        if (text.length > max) throw new UserError(`"${f.label}" is too long. Keep it under ${max} characters.`);
        if (f.type === "tel" && text && !/^[+\d][\d\s()-]{6,19}$/.test(text)) throw new UserError(`Check the number in "${f.label}".`);
        out[f.name] = text;
        break;
      }
      case "email": {
        const text = empty ? "" : String(s).toLowerCase();
        if (text && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)) throw new UserError(`Check the email address in "${f.label}".`);
        out[f.name] = text;
        break;
      }
      case "url": {
        let text = empty ? "" : String(s);
        if (text && !/^[a-z][a-z0-9+.-]*:/i.test(text)) text = `https://${text}`;
        if (text && (!linkOk(text) || text.length > 1000))
          throw new UserError(`Check the link in "${f.label}". It should start with https://`);
        out[f.name] = text;
        break;
      }
      case "image": {
        if (!empty && !FILE_URL.test(String(s))) throw new UserError(`Please upload "${f.label}" again.`);
        out[f.name] = empty ? null : String(s);
        break;
      }
      case "color": {
        if (!empty && !/^#[0-9a-f]{6}$/i.test(String(s))) throw new UserError(`Pick a valid colour for "${f.label}".`);
        out[f.name] = empty ? null : String(s);
        break;
      }
      case "number":
      case "decimal":
      case "money": {
        if (empty) {
          out[f.name] = f.required ? 0 : null;
          break;
        }
        const n = Number(typeof s === "string" ? s.replace(/[,₹\s]/g, "") : s);
        const max = f.max ?? (f.type === "money" ? 1e10 : 2e9);
        if (!Number.isFinite(n) || n < (f.min ?? 0) || n > max) throw new UserError(`Check the number in "${f.label}".`);
        out[f.name] = f.type === "money" ? Math.round(n * 100) : f.type === "number" ? Math.round(n) : n;
        break;
      }
      case "date": {
        if (!empty && (!/^\d{4}-\d{2}-\d{2}$/.test(String(s)) || Number.isNaN(Date.parse(String(s)))))
          throw new UserError(`Check the date in "${f.label}".`);
        out[f.name] = empty ? null : String(s);
        break;
      }
      case "toggle":
        out[f.name] = v === true || v === "true";
        break;
      case "select": {
        if (empty) {
          out[f.name] = null;
          break;
        }
        const hit = f.options?.find((o) => String(o.value) === String(s));
        if (!hit) throw new UserError(`Choose "${f.label}" again. That option is no longer available.`);
        out[f.name] = hit.value;
        break;
      }
      case "multi": {
        const list = Array.isArray(v) ? v.map(String) : [];
        out[f.name] = (f.options ?? [])
          .filter((o) => list.includes(String(o.value)))
          .map((o) => o.value)
          .sort((a, b) => list.indexOf(String(a)) - list.indexOf(String(b)));
        break;
      }
      case "lines":
        out[f.name] = (Array.isArray(v) ? v : String(v ?? "").split("\n"))
          .map((x) => String(x).trim())
          .filter(Boolean)
          .slice(0, 100);
        break;
    }
  }
  return out;
}
