"use client";
import { useContext, useRef, useState, type ReactNode } from "react";
import { Check, ImagePlus, Trash2 } from "lucide-react";
import type { Field, Values } from "@/lib/fields";
import type { Result } from "@/lib/action";
import { rupees } from "@/lib/format";
import { splitLine } from "@/lib/money";
import { DateInput } from "./polish";
import { CloseContext, SwitchBox, useAct, useToast } from "./ui";

const empty = (f: Field) => (f.type === "toggle" ? false : f.type === "multi" || f.type === "lines" ? [] : "");
/** Shrinks a photo in the browser first, so uploads are quick on a phone. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const make = (type: string, q?: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));
  const webp = await make("image/webp", 0.86);
  return webp?.type === "image/webp" ? webp : (await make("image/png"))!;
}
function ImageInput({
  value,
  onChange,
  label,
  id,
  shape,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  id: string;
  shape?: "round" | "wide";
}) {
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    toast = useToast();
  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={`grid h-20 shrink-0 place-items-center overflow-hidden border border-dashed border-field bg-page text-soft ${shape === "round" ? "w-20 rounded-full" : shape === "wide" ? "w-44 rounded-lg" : "w-20 rounded-lg"}`}
        aria-label={`Choose ${label.toLowerCase()}`}
      >
        {value ? (
          <img src={value} alt="" className={`h-full w-full ${shape ? "object-cover" : "object-contain"}`} />
        ) : (
          <ImagePlus size={22} />
        )}
      </button>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-line btn-small" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading" : value ? "Change" : "Choose image"}
        </button>
        {value && (
          <button type="button" className="btn btn-text btn-small" onClick={() => onChange("")}>
            <Trash2 size={16} />
            Remove
          </button>
        )}
      </div>
      <input
        ref={input}
        id={id}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          try {
            const r = await fetch("/api/upload", { method: "POST", body: await shrink(file) });
            const j = await r.json();
            if (!r.ok) throw new Error(j.error);
            onChange(j.url);
          } catch (err) {
            toast(
              err instanceof TypeError
                ? "No connection. Check your internet and try again."
                : err instanceof Error && err.message && !/decode|JSON/.test(err.message)
                  ? err.message
                  : "This file could not be read. Try a JPG or PNG photo.",
              true,
            );
          }
          setBusy(false);
        }}
      />
    </div>
  );
}

/** Ready colours for steps, platforms and categories. Any other can be mixed. */
const DOTS = [
  ["#C6B2F3", "Lavender"],
  ["#A3CBF5", "Sky blue"],
  ["#7CCFB4", "Mint"],
  ["#93D7AE", "Green"],
  ["#F6B795", "Peach"],
  ["#F3A6B9", "Pink"],
  ["#EFA9CC", "Rose"],
  ["#E8DDB0", "Sand"],
  ["#D0CBDD", "Grey"],
];
function Control({ f, value, set, id }: { f: Field; value: any; set: (v: any) => void; id: string }) {
  const hint = f.hint ? `${id}-hint` : undefined;
  const common = {
    id,
    "aria-describedby": hint,
    required: f.required,
    placeholder: f.placeholder,
    value: value ?? "",
    onChange: (e: any) => set(e.target.value),
  };
  switch (f.type) {
    case "textarea":
      return <textarea {...common} rows={4} className="input" maxLength={f.max} />;
    case "lines":
      return (
        <textarea
          {...common}
          value={Array.isArray(value) ? value.join("\n") : value}
          onChange={(e) => set(e.target.value.split("\n"))}
          rows={5}
          className="input"
        />
      );
    case "select":
      return (
        <select {...common} className="input">
          <option value="">{f.required ? "Choose" : "None"}</option>
          {f.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case "multi": {
      const list: string[] = (value ?? []).map(String);
      return (
        <div role="group" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
          {f.options?.map((o) => {
            const on = list.includes(String(o.value));
            return (
              <button
                type="button"
                key={o.value}
                aria-pressed={on}
                onClick={() => set(on ? list.filter((x) => x !== String(o.value)) : [...list, String(o.value)])}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1 ${on ? "border-brand bg-tint font-medium text-brand-ink" : "border-[#cdd1db] bg-white hover:border-field"}`}
              >
                {on && <Check size={15} aria-hidden />}
                {o.label}
              </button>
            );
          })}
          {!f.options?.length && <p className="text-soft">Nothing to choose yet. Add entries in master data.</p>}
        </div>
      );
    }
    case "image":
      return (
        <ImageInput
          id={id}
          label={f.label}
          value={value ?? ""}
          onChange={set}
          shape={f.name === "photo" ? "round" : f.name === "cover" ? "wide" : undefined}
        />
      );
    case "date":
      return <DateInput {...common} />;
    case "color":
      return (
        <div>
          <div className="o-dots">
            {DOTS.map(([hex, name]) => (
              <button
                key={hex}
                type="button"
                aria-label={name}
                title={name}
                aria-pressed={String(value ?? "").toUpperCase() === hex}
                style={{ background: hex }}
                onClick={() => set(hex)}
              />
            ))}
          </div>
          <div className="flex items-center gap-3">
            <input
              type="color"
              aria-label={`${f.label} picker`}
              value={/^#[0-9a-f]{6}$/i.test(value ?? "") ? value : "#D0CBDD"}
              onChange={(e) => set(e.target.value)}
              title="Mix your own colour"
            />
            <input {...common} className="input max-w-36" placeholder="#8462BC" maxLength={7} />
          </div>
        </div>
      );
    case "money":
      return (
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-soft">₹</span>
          <input {...common} inputMode="decimal" className="input num !pl-7" autoComplete="off" />
        </div>
      );
    case "number":
    case "decimal":
      return <input {...common} inputMode={f.type === "number" ? "numeric" : "decimal"} className="input num" autoComplete="off" />;
    default:
      return (
        <input
          {...common}
          type={f.type}
          maxLength={f.max ?? 300}
          className="input"
          autoComplete={
            f.type === "password"
              ? f.name === "current"
                ? "current-password"
                : "new-password"
              : f.type === "email"
                ? "email"
                : f.type === "tel"
                  ? "tel"
                  : undefined
          }
        />
      );
  }
}

/** Draws a whole form from a list of fields. The server checks the same list again when it is saved. */
export function SmartForm({
  fields,
  initial = {},
  action,
  submit = "Save changes",
  extra = {},
  preview,
  onDone,
  sticky,
  before,
  after,
}: {
  fields: Field[];
  initial?: Values;
  action: (v: Values) => Promise<Result<any>>;
  submit?: string;
  extra?: Values;
  preview?: "split";
  onDone?: () => void;
  sticky?: boolean;
  before?: ReactNode;
  after?: ReactNode;
}) {
  const [v, setV] = useState<Values>(() =>
    Object.fromEntries(
      fields.map((f) => {
        const x = initial[f.name];
        return [
          f.name,
          x === undefined || x === null
            ? empty(f)
            : f.type === "money"
              ? String(Number(x) / 100)
              : f.type === "number" || f.type === "decimal"
                ? String(x)
                : f.type === "select"
                  ? String(x)
                  : x,
        ];
      }),
    ),
  );
  const [pending, act] = useAct();
  const close = useContext(CloseContext);
  const sections = [...new Set(fields.map((f) => f.section ?? ""))];
  const amount = Math.round(Number(String(v.brandAmount ?? "").replace(/[,₹\s]/g, "")) * 100) || 0;
  const split =
    preview === "split" && amount > 0
      ? splitLine(
          amount,
          v.commissionType,
          v.commissionType === "fixed"
            ? Math.round(Number(String(v.commissionFixed).replace(/[,₹\s]/g, "")) * 100) || 0
            : Number(v.commissionPercent) || 0,
        )
      : null;
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        act(
          () => action({ ...v, ...extra }),
          () => {
            onDone?.();
            close?.();
          },
        );
      }}
    >
      {before}
      <div className="space-y-8">
        {sections.map((s) => (
          <fieldset key={s} className="min-w-0">
            {s && <legend className="title mb-3 text-[1.0625rem]">{s}</legend>}
            <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
              {fields
                .filter((f) => (f.section ?? "") === s && (!f.when || v[f.when.name] === f.when.is))
                .map((f) => {
                  const id = `f-${f.name}`,
                    set = (x: any) => setV((o) => ({ ...o, [f.name]: x }));
                  const full = f.wide || ["textarea", "multi", "image", "lines", "toggle"].includes(f.type);
                  if (f.type === "toggle")
                    return (
                      <div key={f.name} className="flex items-start gap-3 sm:col-span-2">
                        <SwitchBox on={!!v[f.name]} onChange={set} label={f.label} />
                        <div className="pt-0.5">
                          <p className="font-medium" onClick={() => set(!v[f.name])}>
                            {f.label}
                          </p>
                          {f.hint && <p className="text-[0.875rem] text-soft">{f.hint}</p>}
                        </div>
                      </div>
                    );
                  return (
                    <div key={f.name} className={`min-w-0 ${full ? "sm:col-span-2" : ""}`}>
                      <label id={`${id}-label`} htmlFor={f.type === "multi" ? undefined : id} className="mb-1 block font-medium">
                        {f.label}
                        {!f.required && !["image", "multi"].includes(f.type) && <span className="font-normal text-soft"> (optional)</span>}
                      </label>
                      <Control f={f} id={id} value={v[f.name]} set={set} />
                      {f.hint && (
                        <p id={`${id}-hint`} className="mt-1 text-[0.875rem] text-soft">
                          {f.hint}
                        </p>
                      )}
                    </div>
                  );
                })}
            </div>
          </fieldset>
        ))}
      </div>
      {split && (
        <div className="mt-5 grid grid-cols-2 gap-3 rounded-lg border border-line bg-page px-4 py-3" aria-live="polite">
          <div>
            <p className="text-soft">Your commission</p>
            <p className="title num text-lg">{rupees(split.commissionAmount)}</p>
          </div>
          <div>
            <p className="text-soft">Influencer gets</p>
            <p className="title num text-lg">{rupees(split.influencerAmount)}</p>
          </div>
        </div>
      )}
      {after}
      <div
        className={`mt-6 flex flex-wrap gap-2 ${sticky ? "sticky bottom-[3.9rem] z-10 -mx-5 -mb-5 border-t border-line bg-white px-5 py-3 max-md:rounded-b-xl md:bottom-0 md:-mx-6 md:-mb-6 md:rounded-b-xl md:px-6" : ""}`}
      >
        <button type="submit" className="btn btn-main min-w-28" disabled={pending}>
          {pending ? "Saving" : submit}
        </button>
        {close && (
          <button type="button" className="btn btn-line" onClick={close}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
