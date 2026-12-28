"use client";
import { soft } from "@/lib/colors";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, GripVertical, MessageCircle, Search, Trash2, Upload } from "lucide-react";
import { bulkInfluencers, importInfluencers, setInfluencer } from "@/actions/people";
import { moveDeal, saveShortlist } from "@/actions/deals";
import { addLogin, resetPassword, saveRole } from "@/actions/logins";
import { PERMISSIONS } from "@/lib/config";
import type { Field } from "@/lib/fields";
import { count, rupees, rupeesShort, whatsappLink } from "@/lib/format";
import { Avatar, Verified } from "./avatar";
import { Badge, statusTone } from "./bits";
import { ActButton, CopyButton, Dialog, Switch, useAct, useReveal } from "./ui";
import { SmartForm } from "./form";

/* ---------- Influencer list ---------- */
export type PersonRow = {
  id: number;
  name: string;
  photo: string | null;
  niches: string;
  city: string;
  followers: number;
  visible: boolean;
  featured: boolean;
  verified: boolean;
  status: string;
  campaigns: number;
  owed: number | null;
};
export function PeopleTable({
  rows,
  canEdit,
  canDelete,
  money,
}: {
  rows: PersonRow[];
  canEdit: boolean;
  canDelete: boolean;
  money: boolean;
}) {
  const [sel, setSel] = useState<number[]>([]);
  const ids = sel.filter((i) => rows.some((r) => r.id === i));
  const done = () => setSel([]);
  const [pending, act] = useAct();
  return (
    <>
      {ids.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-t-xl border-b border-line bg-tint px-4 py-2 md:px-5">
          <p className="mr-auto font-medium">{ids.length} selected</p>
          <button className="btn btn-line btn-small" disabled={pending} onClick={() => act(() => bulkInfluencers(ids, "show"), done)}>
            <Eye size={16} aria-hidden />
            Show
          </button>
          <button className="btn btn-line btn-small" disabled={pending} onClick={() => act(() => bulkInfluencers(ids, "hide"), done)}>
            <EyeOff size={16} aria-hidden />
            Hide
          </button>
          {canDelete && (
            <ActButton
              className="btn btn-line btn-small text-bad"
              title={`Delete ${ids.length} influencers?`}
              confirm="They move to the bin and brands no longer see them. You can restore them from the bin."
              confirmLabel="Move to the bin"
              action={async () => {
                const r = await bulkInfluencers(ids, "delete");
                if (r.ok) done();
                return r;
              }}
            >
              <Trash2 size={16} aria-hidden />
              Delete
            </ActButton>
          )}
        </div>
      )}
      <table className="grid-table">
        <thead>
          <tr>
            {canEdit && (
              <th className="w-10">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  className="h-4 w-4 align-middle"
                  checked={ids.length === rows.length && rows.length > 0}
                  onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])}
                />
              </th>
            )}
            <th>Influencer</th>
            <th>Niches</th>
            <th className="right">Followers</th>
            <th className="right">Campaigns</th>
            {money && <th className="right">Still to pay</th>}
            <th>Status</th>
            <th>Visible to brands</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              {canEdit && (
                <td className="max-lg:!hidden">
                  <input
                    type="checkbox"
                    aria-label={`Select ${r.name}`}
                    className="h-4 w-4 align-middle"
                    checked={sel.includes(r.id)}
                    onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))}
                  />
                </td>
              )}
              <td className="lead">
                <div className="flex items-center gap-3">
                  <Avatar name={r.name} photo={r.photo} size={38} />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1">
                      <Link href={`/admin/influencers/${r.id}`} className="open">
                        {r.name}
                      </Link>
                      {r.verified && <Verified size={16} />}
                    </p>
                    <p className="text-[0.875rem] text-soft">{r.city}</p>
                  </div>
                </div>
              </td>
              <td data-label="Niches">{r.niches}</td>
              <td data-label="Followers" className="right num">
                {r.followers ? count(r.followers) : ""}
              </td>
              <td data-label="Campaigns" className="right num">
                {r.campaigns || ""}
              </td>
              {money && (
                <td data-label="Still to pay" className="right num">
                  {r.owed ? rupees(r.owed) : ""}
                </td>
              )}
              <td data-label="Status">
                <Badge color={statusTone(r.status)}>
                  {r.status === "active" ? "Active" : r.status === "pending" ? "To approve" : "Inactive"}
                </Badge>
              </td>
              <td data-label="Visible to brands">
                {canEdit ? (
                  <Switch on={r.visible} label={`Show ${r.name} to brands`} action={(v) => setInfluencer(r.id, { visible: v })} />
                ) : r.visible ? (
                  "Yes"
                ) : (
                  "No"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/* ---------- Import from Excel ---------- */
function readSheet(text: string) {
  const sep = text.split("\n")[0].includes("\t") ? "\t" : ",";
  const rows: string[][] = [[]];
  let cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) {
      rows[rows.length - 1].push(cell);
      cell = "";
    } else if (c === "\n") {
      rows[rows.length - 1].push(cell);
      cell = "";
      rows.push([]);
    } else if (c !== "\r") cell += c;
  }
  rows[rows.length - 1].push(cell);
  const head = rows[0].map((h) => h.replace("\ufeff", "").trim().toLowerCase().replace(/\s+/g, "_"));
  return rows
    .slice(1)
    .filter((r) => r.some((x) => x.trim()))
    .map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}
export function ImportForm() {
  const [text, setText] = useState(""),
    [pending, act] = useAct();
  const rows = useMemo(() => (text.trim() ? readSheet(text.trim()) : []), [text]);
  const good = rows.filter((r) => r.name);
  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="sheet" className="mb-1 block font-medium">
          Copy the cells from Excel or Google Sheets and paste them here
        </label>
        <textarea
          id="sheet"
          rows={8}
          className="input font-mono text-sm"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"name\tphone\tcity\tniche\tinstagram\tinstagram_followers"}
        />
      </div>
      <label className="btn btn-line w-fit cursor-pointer focus-within:outline-2">
        <Upload size={18} />
        Or choose a CSV file
        <input
          type="file"
          accept=".csv,text/csv,text/plain"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) setText(await f.text());
          }}
        />
      </label>
      {rows.length > 0 &&
        (good.length ? (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="grid-table keep">
              <thead>
                <tr>
                  {["name", "phone", "city", "niche", "instagram", "instagram_followers"].map((h) => (
                    <th key={h}>{h.replace("_", " ")}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {good.slice(0, 5).map((r, i) => (
                  <tr key={i}>
                    {["name", "phone", "city", "niche", "instagram", "instagram_followers"].map((h) => (
                      <td key={h}>{r[h]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p role="alert" className="text-bad">
            The first row needs column titles, and one of them must be "name".
          </p>
        ))}
      <button className="btn btn-main" disabled={!good.length || pending} onClick={() => act(() => importInfluencers(good))}>
        {pending ? "Adding" : good.length ? `Add ${good.length} influencers` : "Add influencers"}
      </button>
    </div>
  );
}

/* ---------- Campaign board ---------- */
export type DealCard = {
  id: number;
  no: string;
  title: string;
  brand: string;
  people: { name: string; photo: string | null }[];
  total: number | null;
  due: string;
  late: string;
  stageId: number;
};
export function DealBoard({
  stages,
  deals,
  more,
  canEdit,
}: {
  stages: { id: number; name: string; color: string }[];
  deals: DealCard[];
  /** older campaigns of a stage that are not drawn here */ more: Record<number, { count: number; sum: number; href: string }>;
  canEdit: boolean;
}) {
  const [now, setNow] = useState(deals),
    [over, setOver] = useState<number | null>(null),
    [, act] = useAct();
  useEffect(() => setNow(deals), [deals]);
  const move = (id: number, stageId: number) => {
    const before = now;
    if (before.find((d) => d.id === id)?.stageId === stageId) return;
    setNow(before.map((d) => (d.id === id ? { ...d, stageId } : d)));
    act(async () => {
      let moved = false;
      try {
        const r = await moveDeal(id, stageId);
        moved = r.ok;
        return r;
      } finally {
        if (!moved) setNow(before); // refused or no internet: the card goes back to where it really is
      }
    });
  };
  return (
    <div
      className="relative -mx-4 flex snap-x items-start gap-3 overflow-x-auto px-4 pb-4 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8"
      tabIndex={0}
      role="group"
      aria-label="Campaigns by stage"
    >
      {stages.map((s) => {
        const mine = now.filter((d) => d.stageId === s.id),
          older = more[s.id],
          sum = mine.reduce((a, d) => a + (d.total ?? 0), older?.sum ?? 0);
        return (
          <section
            key={s.id}
            aria-label={s.name}
            className={`min-h-40 w-[82vw] shrink-0 snap-center rounded-xl border p-2 sm:w-[17.5rem] ${over === s.id ? "border-brand bg-tint" : "border-line bg-[#eef0f5]"}`}
            onDragOver={(e) => {
              if (canEdit) {
                e.preventDefault();
                setOver(s.id);
              }
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const id = Number(e.dataTransfer.getData("text/plain"));
              if (id) move(id, s.id);
            }}
          >
            <h2 className="flex min-h-9 items-center justify-between gap-2 px-1.5">
              <span className="font-semibold">
                <i aria-hidden className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: soft(s.color) }} />
                {s.name} <span className="num font-normal text-soft">{mine.length + (older?.count ?? 0)}</span>
              </span>
              {sum > 0 && <span className="num text-[0.875rem] text-soft">{rupeesShort(sum)}</span>}
            </h2>
            <div className="mt-1 space-y-2">
              {mine.map((d) => (
                <article
                  key={d.id}
                  draggable={canEdit}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", String(d.id));
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  className="rounded-lg border border-line bg-white p-3"
                >
                  <div className="flex items-start gap-1">
                    <Link href={`/admin/deals/${d.id}`} className="open flex-1 leading-snug">
                      {d.title}
                    </Link>
                    {canEdit && <GripVertical size={16} aria-hidden className="mt-0.5 shrink-0 cursor-grab text-field max-md:hidden" />}
                  </div>
                  <p className="text-[0.875rem] text-soft">{d.brand}</p>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    {d.people.length > 0 ? (
                      <span className="flex items-center" title={d.people.map((p) => p.name).join(", ")}>
                        <span className="sr-only">{d.people.map((p) => p.name).join(", ")}</span>
                        {d.people.slice(0, 4).map((p, i) => (
                          <span key={p.name} className={`rounded-full ring-2 ring-white ${i ? "-ml-1" : ""}`}>
                            <Avatar name={p.name} photo={p.photo} size={24} />
                          </span>
                        ))}
                        {d.people.length > 4 && <span className="num ml-1.5 text-[0.8125rem] text-soft">+{d.people.length - 4}</span>}
                      </span>
                    ) : (
                      <span className="text-[0.875rem] text-soft">No influencer yet</span>
                    )}
                    {d.total !== null && <span className="num font-semibold">{rupees(d.total)}</span>}
                  </div>
                  {(d.late || d.due) && (
                    <p className={`mt-1.5 text-[0.875rem] ${d.late ? "font-medium text-bad" : "text-soft"}`}>{d.late || d.due}</p>
                  )}
                  {canEdit && (
                    <select
                      aria-label={`Move ${d.title} to`}
                      className="input mt-2 md:hidden"
                      value={d.stageId}
                      onChange={(e) => move(d.id, Number(e.target.value))}
                    >
                      {stages.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  )}
                </article>
              ))}
              {older && (
                <Link href={older.href} className="btn btn-text btn-small w-full">
                  See {older.count.toLocaleString("en-IN")} older
                </Link>
              )}
              {!mine.length && !older && <p className="px-1.5 pb-2 pt-1 text-[0.875rem] text-soft">No campaigns here</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
export function StageSelect({
  dealId,
  stageId,
  stages,
  lost,
  warning,
}: {
  dealId: number;
  stageId: number;
  stages: { value: string | number; label: string }[];
  lost: number[];
  warning?: string;
}) {
  const [pending, act] = useAct(),
    [cancel, setCancel] = useState<number | null>(null);
  return (
    <>
      <select
        aria-label="Stage"
        className="input !w-auto font-medium"
        disabled={pending}
        value={stageId}
        onChange={(e) => {
          const to = Number(e.target.value);
          if (warning && lost.includes(to)) setCancel(to);
          else act(() => moveDeal(dealId, to));
        }}
      >
        {stages.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      <Dialog open={cancel !== null} onClose={() => setCancel(null)} title="Cancel this campaign?">
        <p className="mb-6">{warning}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className="btn btn-line" onClick={() => setCancel(null)}>
            Keep it
          </button>
          <button
            type="button"
            className="btn btn-bad"
            disabled={pending}
            onClick={() =>
              act(
                () => moveDeal(dealId, cancel!, true),
                () => setCancel(null),
              )
            }
          >
            Cancel the campaign
          </button>
        </div>
      </Dialog>
    </>
  );
}

/* ---------- WhatsApp with a ready message ---------- */
/** WhatsApp opens with the message typed; a person presses send. */
export function SendMessage({
  phone,
  templates,
  words,
  label = "WhatsApp",
  className = "btn btn-line",
  icon,
}: {
  phone: string;
  templates: { id: number; name: string; body: string }[];
  words: Record<string, string>;
  label?: string;
  className?: string;
  /** only the picture, with the label for screen readers */ icon?: boolean;
}) {
  const [open, setOpen] = useState(false),
    [text, setText] = useState("");
  const fill = (body: string) =>
    body.replace(/\{(\w+)\}/g, (all, k) => {
      const v = words[k];
      return v === undefined ? all : v.startsWith("/") ? location.origin + v : v;
    });
  const link = whatsappLink(phone, text);
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          setText(templates[0] ? fill(templates[0].body) : "");
          setOpen(true);
        }}
      >
        <MessageCircle size={17} aria-hidden />
        {icon ? <span className="sr-only">{label}</span> : label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Send a WhatsApp message">
        <div className="space-y-5">
          {templates.length > 0 && (
            <div>
              <label htmlFor="tpl" className="mb-1 block font-medium">
                Start from
              </label>
              <select
                id="tpl"
                className="input"
                onChange={(e) => setText(fill(templates.find((t) => String(t.id) === e.target.value)?.body ?? ""))}
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
                <option value="">An empty message</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor="msg" className="mb-1 block font-medium">
              Message
            </label>
            <textarea id="msg" rows={7} className="input" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer" className="btn btn-main" onClick={() => setOpen(false)}>
              Open WhatsApp
            </a>
          ) : (
            <div>
              <p className="mb-3 text-soft">There is no working WhatsApp number saved, so copy the message instead.</p>
              <CopyButton text={text}>Copy message</CopyButton>
            </div>
          )}
        </div>
      </Dialog>
    </>
  );
}

/* ---------- Logins ---------- */
type NewLogin = { email: string; password: string };
function LoginText({ login, phone }: { login: NewLogin; phone?: string }) {
  const text = `Your login: ${location.origin}/login\nEmail: ${login.email}\nPassword: ${login.password}\nYou will be asked to choose your own password.`;
  const link = whatsappLink(phone ?? "", text);
  return (
    <>
      <p>Send this now. The password is shown only once.</p>
      <pre className="my-4 whitespace-pre-wrap rounded-lg border border-line bg-page p-4 font-sans">{text}</pre>
      <div className="flex flex-wrap gap-2">
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className="btn btn-main">
            <MessageCircle size={17} aria-hidden />
            Send on WhatsApp
          </a>
        )}
        <CopyButton text={text} className="btn btn-line">
          Copy
        </CopyButton>
      </div>
    </>
  );
}
export function CreateLogin({
  fields,
  initial,
  extra,
  label = "Create login",
  phone,
  className = "btn btn-main",
}: {
  fields: Field[];
  initial?: Record<string, unknown>;
  extra?: Record<string, unknown>;
  label?: string;
  phone?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false),
    reveal = useReveal();
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Create a login">
        <SmartForm
          fields={fields}
          initial={initial}
          extra={extra}
          submit="Create login"
          onDone={() => setOpen(false)}
          action={async (v) => {
            const r = await addLogin(v);
            if (r.ok && r.data) reveal("Login is ready", <LoginText login={r.data} phone={phone} />);
            return r;
          }}
        />
      </Dialog>
    </>
  );
}
export function ResetPassword({ userId, name, phone }: { userId: string; name: string; phone?: string }) {
  const reveal = useReveal();
  return (
    <ActButton
      className="btn btn-line btn-small"
      title={`Give ${name} a new password?`}
      confirm="Their current password stops working and they are signed out everywhere."
      confirmLabel="Make a new password"
      action={async () => {
        const r = await resetPassword(userId);
        if (r.ok && r.data) reveal("New password", <LoginText login={r.data} phone={phone} />);
        return r;
      }}
    >
      New password
    </ActButton>
  );
}
function RoleEditor({
  id,
  name = "",
  permissions = [],
  onDone,
}: {
  id: number | null;
  name?: string;
  permissions?: string[];
  onDone?: () => void;
}) {
  const [n, setN] = useState(name),
    [p, setP] = useState(permissions),
    [pending, act] = useAct();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        act(() => saveRole(id, n, p), onDone);
      }}
    >
      <label htmlFor="role" className="mb-1 block font-medium">
        Role name
      </label>
      <input id="role" className="input" value={n} maxLength={40} required onChange={(e) => setN(e.target.value)} />
      <div className="mt-6 grid gap-x-8 gap-y-6 md:grid-cols-2">
        {[...new Set(PERMISSIONS.map((x) => x.group))].map((g) => (
          <fieldset key={g}>
            <legend className="title mb-1 text-[1rem]">{g}</legend>
            {PERMISSIONS.filter((x) => x.group === g).map((x) => (
              <label key={x.key} className="flex min-h-10 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  className="h-4 w-4 shrink-0"
                  checked={p.includes(x.key)}
                  onChange={(e) => setP(e.target.checked ? [...p, x.key] : p.filter((y) => y !== x.key))}
                />
                {x.label}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <button className="btn btn-main mt-7" disabled={pending}>
        Save role
      </button>
    </form>
  );
}
export function RoleButton(props: { id: number | null; name?: string; permissions?: string[]; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={props.className ?? "btn btn-line btn-small"} onClick={() => setOpen(true)}>
        {props.label}
      </button>
      <Dialog wide open={open} onClose={() => setOpen(false)} title={props.id ? `Change ${props.name}` : "Add a role"}>
        <RoleEditor {...props} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

/* ---------- Shortlist maker ---------- */
export function ShortlistMaker({
  id,
  fields,
  initial,
  people,
  picked,
}: {
  id: number | null;
  fields: Field[];
  initial: Record<string, unknown>;
  people: { id: number; name: string; photo: string | null; about: string; hidden: boolean }[];
  picked: number[];
}) {
  const [sel, setSel] = useState(picked),
    [q, setQ] = useState("");
  const found = people.filter((p) => `${p.name} ${p.about}`.toLowerCase().includes(q.toLowerCase()));
  /* the first ones only, so a list of thousands stays quick. Anyone already picked is always there to be taken off again */
  const list =
    found.length > 60
      ? [...found.filter((p) => sel.includes(p.id)), ...found.filter((p) => !sel.includes(p.id))].slice(0, Math.max(60, sel.length))
      : found;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[1.15fr_1fr]">
      <div className="min-w-0">
        <h2 className="title mb-3 text-[1.0625rem]">
          Pick influencers <span className="num font-normal text-soft">{sel.length} picked</span>
        </h2>
        <label className="relative mb-3 block">
          <span className="sr-only">Search influencers</span>
          <Search size={17} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
          <input
            type="search"
            className="input !pl-9"
            placeholder="Search by name, niche or city"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <div className="rows max-h-[34rem] overflow-y-auto rounded-lg border border-line">
          {list.map((p) => {
            const on = sel.includes(p.id);
            return (
              <label key={p.id} className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 ${on ? "bg-tint" : "bg-white"}`}>
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={on}
                  onChange={() => setSel(on ? sel.filter((x) => x !== p.id) : [...sel, p.id])}
                />
                <Avatar name={p.name} photo={p.photo} size={36} />
                <span className="min-w-0">
                  <span className="font-semibold">{p.name}</span>
                  <span className="block truncate text-[0.875rem] text-soft">
                    {p.about}
                    {p.hidden && " (hidden from brands)"}
                  </span>
                </span>
              </label>
            );
          })}
          {!list.length && <p className="p-5 text-soft">No one matches.</p>}
        </div>
        {found.length > list.length && (
          <p className="mt-2 text-[0.875rem] text-soft">
            Showing {list.length} of {found.length}. Search to find someone else.
          </p>
        )}
      </div>
      <SmartForm
        fields={fields}
        initial={initial}
        extra={{ influencerIds: sel }}
        submit={id ? "Save shortlist" : "Create shortlist"}
        action={(v) => saveShortlist(id, v)}
      />
    </div>
  );
}
