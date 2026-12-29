"use client";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "./office.css";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Building2, Check, UserRound } from "lucide-react";
import type { SampleLogin } from "@/lib/sample-logins";
import { fullLogin } from "@/lib/format";
import { askForPassword } from "@/actions/outside";
import { changeMyPassword } from "@/actions/account";
import { firstSetup } from "@/actions/setup";
import { whereToGo } from "@/actions/account";
import type { Field } from "@/lib/fields";
import { AuthScene } from "./auth-scene";
import { SmartForm } from "./form";
import { CopyButton } from "./ui";
import { encode } from "uqr";

const post = (path: string, body: unknown) =>
  fetch(`/api/auth/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(
    () => null,
  );
const OFFLINE = "No connection. Check your internet and try again.";
async function goHome() {
  const go = await whereToGo();
  location.href = go.ok && go.data ? go.data : "/login";
}
/** Answers with "code" when the phone code is needed next, an error in plain words, or nothing when signed in. */
async function signIn(email: string, password: string) {
  const r = await post("sign-in/email", { email: fullLogin(email), password });
  if (!r) return OFFLINE;
  const j = await r.json().catch(() => null);
  if (r.ok) {
    if (j?.twoFactorRedirect) return "code";
    await goHome();
    return "";
  }
  if (r.status === 429) return j?.message ?? "Too many tries. Wait a minute, then try again.";
  if (r.status === 403) return j?.message ?? "This login is not active.";
  return "The email or password is not right.";
}
/** Sends a phone code or a backup code. Gives back what went wrong, or nothing. */
async function sendCode(code: string, backup: boolean, trustDevice: boolean) {
  const r = await post(backup ? "two-factor/verify-backup-code" : "two-factor/verify-totp", {
    code: backup ? code.trim() : code.replace(/\D/g, ""),
    trustDevice,
  });
  if (!r) return OFFLINE;
  if (r.ok) return "";
  if (r.status === 429) return "Too many wrong codes. Wait 15 minutes, then try again.";
  const j = await r.json().catch(() => null);
  return j?.code === "INVALID_TWO_FACTOR_COOKIE" || j?.code === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE"
    ? "This took too long, or there were too many tries. Go back and sign in again."
    : backup
      ? "This backup code is not right, or it was used before."
      : "This code is not right. Use the newest one, and check that the clock on your phone is set automatically.";
}
const ErrorNote = ({ text }: { text: string }) =>
  text ? (
    <p role="alert" className="rounded-lg border border-[#f3cdc9] bg-[#fdf1f0] px-3.5 py-2 text-bad">
      {text}
    </p>
  ) : null;
function CodeStep({ back }: { back: () => void }) {
  const [code, setCode] = useState(""),
    [backup, setBackup] = useState(false),
    [trust, setTrust] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const m = await sendCode(code, backup, trust);
        if (m) {
          setError(m);
          setBusy(false);
        } else await goHome();
      }}
    >
      <div>
        <h2 className="title text-[1.0625rem]">{backup ? "Use a backup code" : "Enter the code from your phone"}</h2>
        <p className="mt-1 text-soft">
          {backup
            ? "One of the codes you saved when you set this up. Each one works once."
            : "Open the authenticator app and type the 6 digits it shows for this app."}
        </p>
      </div>
      <div>
        <label htmlFor="code" className="mb-1 block font-medium">
          {backup ? "Backup code" : "6-digit code"}
        </label>
        <input
          key={String(backup)}
          id="code"
          className="input num"
          autoFocus
          required
          autoComplete="one-time-code"
          inputMode={backup ? "text" : "numeric"}
          maxLength={backup ? 20 : 7}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </div>
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={trust} onChange={(e) => setTrust(e.target.checked)} />
        <span>Do not ask on this device for 30 days. Only tick this on your own phone or computer.</span>
      </label>
      <ErrorNote text={error} />
      <button type="submit" className="btn btn-main w-full" disabled={busy}>
        {busy ? "Checking" : "Continue"}
      </button>
      <div className="flex flex-wrap justify-between gap-2">
        <button
          type="button"
          className="btn btn-text btn-small"
          onClick={() => {
            setBackup(!backup);
            setCode("");
            setError("");
          }}
        >
          {backup ? "Use the phone code" : "I do not have my phone"}
        </button>
        <button type="button" className="btn btn-text btn-small" onClick={back}>
          Back
        </button>
      </div>
    </form>
  );
}
/** A picture the phone can scan. It is drawn here in the browser, so the secret goes nowhere else. */
function Qr({ text }: { text: string }) {
  const { size, data } = encode(text, { ecc: "M", border: 2 });
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="Picture to scan with the authenticator app"
      className="h-52 w-52 shrink-0 rounded-lg border border-line bg-white"
      shapeRendering="crispEdges"
    >
      <path fill="#000" d={data.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : "")).join("")).join("")} />
    </svg>
  );
}
/** Switches the phone code on, step by step, or off again. */
export function PhoneCodeForm({ on, must }: { on: boolean; must: boolean }) {
  const [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const [secret, setSecret] = useState<{ uri: string; codes: string[] } | null>(null);
  const work = (f: () => Promise<string>) => async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const m = await f().catch(() => OFFLINE);
    if (m) {
      setError(m);
      setBusy(false);
    }
  };
  const askPassword = (
    <div>
      <label htmlFor="password" className="mb-1 block font-medium">
        Your password
      </label>
      <input
        id="password"
        type="password"
        required
        autoComplete="current-password"
        className="input"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
    </div>
  );
  if (on)
    return (
      <form
        className="space-y-4"
        onSubmit={work(async () => {
          const r = await post("two-factor/disable", { password });
          if (!r) return OFFLINE;
          if (!r.ok) return "The password is not right.";
          location.reload();
          return "";
        })}
      >
        <p className="flex items-center gap-2 font-semibold">
          <Check size={20} className="text-good" />
          The phone code is on
        </p>
        <p className="text-soft">
          {must
            ? "Office logins always need it. To move to a new phone, turn it off here and set it up again straight away."
            : "You can turn it off with your password."}
        </p>
        {askPassword}
        <ErrorNote text={error} />
        <button type="submit" className="btn btn-line" disabled={busy}>
          {must ? "Set it up again" : "Turn it off"}
        </button>
      </form>
    );
  if (!secret)
    return (
      <form
        className="space-y-4"
        onSubmit={work(async () => {
          const r = await post("two-factor/enable", { password });
          if (!r) return OFFLINE;
          if (r.status === 429) return "Too many tries. Wait a minute, then try again.";
          const j = await r.json().catch(() => null);
          if (!r.ok || !j?.totpURI) return "The password is not right.";
          setSecret({ uri: j.totpURI, codes: j.backupCodes });
          setBusy(false);
          return "";
        })}
      >
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Install an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator. Both are free.</li>
          <li>Type your password here and press Next.</li>
        </ol>
        {askPassword}
        <ErrorNote text={error} />
        <button type="submit" className="btn btn-main w-full" disabled={busy}>
          Next
        </button>
      </form>
    );
  const key = new URL(secret.uri).searchParams.get("secret") ?? "";
  return (
    <form
      className="space-y-6"
      onSubmit={work(async () => {
        const m = await sendCode(code, false, false);
        if (!m) await goHome();
        return m;
      })}
    >
      <section>
        <h2 className="title text-[1.0625rem]">1. Scan this with the authenticator app</h2>
        <div className="mt-3 flex flex-wrap items-center gap-5">
          <Qr text={secret.uri} />
          <div className="min-w-0 flex-1">
            <p className="text-soft">Cannot scan? Type this key in the app instead:</p>
            <p className="num mt-1 break-all font-semibold">{key.replace(/(.{4})/g, "$1 ").trim()}</p>
          </div>
        </div>
      </section>
      <section>
        <h2 className="title text-[1.0625rem]">2. Save these backup codes</h2>
        <p className="mt-1 text-soft">Each one lets you in once if you lose your phone. They are shown only now.</p>
        <ul className="num mt-3 grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg border border-line bg-page p-4 font-semibold">
          {secret.codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="mt-3">
          <CopyButton text={secret.codes.join("\n")}>Copy the codes</CopyButton>
        </div>
        <label className="mt-3 flex cursor-pointer items-start gap-3">
          <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          <span>I have written these down or saved them somewhere safe</span>
        </label>
      </section>
      <section>
        <h2 className="title text-[1.0625rem]">3. Type the 6-digit code the app shows</h2>
        <label htmlFor="code" className="sr-only">
          6-digit code
        </label>
        <input
          id="code"
          className="input num mt-3"
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </section>
      <ErrorNote text={error} />
      <button type="submit" className="btn btn-main w-full" disabled={busy || !saved}>
        Switch it on
      </button>
    </form>
  );
}
export function LoginForm({ tests = [] }: { tests?: SampleLogin[] }) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [show, setShow] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [step, setStep] = useState<"password" | "code">("password");
  if (step === "code")
    return (
      <CodeStep
        back={() => {
          setStep("password");
          setPassword("");
        }}
      />
    );
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const m = await signIn(email, password).catch(() => OFFLINE);
        if (m === "code") {
          setStep("code");
          setBusy(false);
        } else if (m) {
          setError(m);
          setBusy(false);
        }
      }}
    >
      <div>
        <label htmlFor="email" className="mb-1 block font-medium">
          Email
        </label>
        <input
          id="email"
          type="text"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoComplete="username"
          className="input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div>
        <div className="mb-1 flex justify-between">
          <label htmlFor="password" className="font-medium">
            Password
          </label>
          <button type="button" className="link text-[0.875rem]" onClick={() => setShow(!show)}>
            {show ? "Hide" : "Show"}
          </button>
        </div>
        <input
          id="password"
          type={show ? "text" : "password"}
          required
          autoComplete="current-password"
          className="input"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <ErrorNote text={error} />
      <button type="submit" className="btn btn-main w-full" disabled={busy}>
        {busy ? "Signing in" : "Sign in"}
      </button>
      <p>
        <Link href="/forgot" className="link">
          I forgot my password
        </Link>
      </p>
      {tests.length > 0 && (
        <section aria-label="Test logins" className="rounded-lg border border-line bg-page p-4">
          <h2 className="font-semibold">Test logins</h2>
          <p className="mb-3 text-[0.875rem] text-soft">Shown only on your own computer, while the sample data is in the app.</p>
          <ul className="space-y-2">
            {tests.map((t) => (
              <li key={t.email} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-white py-2 pl-3 pr-2">
                <span className="min-w-0">
                  <span className="block font-semibold">{t.who}</span>
                  <span className="block break-all text-[0.8125rem] text-soft">{t.email}</span>
                  <span className="block text-[0.875rem] text-soft">{t.password}</span>
                </span>
                <button
                  type="button"
                  className="btn btn-line btn-small"
                  aria-label={`Use the ${t.who} test login`}
                  onClick={() => {
                    setEmail(t.email);
                    setPassword(t.password);
                    setError("");
                  }}
                >
                  Use
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </form>
  );
}
export function SetupForm({ needsCode, sample }: { needsCode: boolean; sample: boolean }) {
  const fields: Field[] = [
    ...(needsCode
      ? [
          {
            name: "code",
            label: "Setup code",
            type: "password",
            required: true,
            wide: true,
            hint: "The code you chose when you put the app online.",
          } as Field,
        ]
      : []),
    { name: "name", label: "Your name", type: "text", required: true },
    { name: "email", label: "Email", type: "email", required: true },
    {
      name: "password",
      label: "Password",
      type: "password",
      required: true,
      hint: "At least 12 characters. A short sentence is easy to remember. Write it down somewhere safe.",
      wide: true,
    },
    ...(sample
      ? [
          {
            name: "sample",
            label: "Fill the app with sample data",
            type: "toggle",
            hint: "Good for a first look. You can remove it later with one button.",
          } as Field,
        ]
      : []),
  ];
  return (
    <SmartForm
      fields={fields}
      initial={{ sample }}
      submit="Create my login"
      action={async (v) => {
        const r = await firstSetup(v);
        if (r.ok) await signIn(v.email, v.password);
        return r;
      }}
    />
  );
}
export function PasswordForm({ min }: { min: number }) {
  return (
    <SmartForm
      submit="Change password"
      fields={[
        { name: "current", label: "Current password", type: "password", required: true, wide: true },
        { name: "next", label: "New password", type: "password", required: true, wide: true, hint: `At least ${min} characters.` },
        { name: "again", label: "New password again", type: "password", required: true, wide: true },
      ]}
      action={async (v) => {
        const r = await changeMyPassword(v);
        if (r.ok)
          setTimeout(() => {
            location.href = "/login";
          }, 1200);
        return r;
      }}
    />
  );
}
/** Always gives the same answer, so nobody can find out who has a login here. */
export function ForgotForm({ phone }: { phone: string }) {
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <div role="status">
        <h2 className="title text-[1.0625rem]">We have told the office</h2>
        <p className="mt-2 text-soft">
          If this email has a login here, the office checks that it is really you and sends you a new password
          {phone ? (
            <>
              . In a hurry? Call{" "}
              <a className="link num" href={`tel:${phone}`}>
                {phone}
              </a>
            </>
          ) : (
            ""
          )}
          .
        </p>
        <Link href="/login" className="btn btn-main mt-5">
          Back to sign in
        </Link>
      </div>
    );
  return (
    <SmartForm
      submit="Ask for a new password"
      fields={[{ name: "email", label: "The email you sign in with", type: "email", required: true, wide: true }]}
      action={async (v) => {
        const r = await askForPassword(v);
        if (!r.ok) return r;
        setSent(true);
        return { ok: true };
      }}
    />
  );
}
type Kind = "influencer" | "brand";
/** Sign in or sign up, and when signing up, as whom. */
export function AuthTabs({ now, kinds }: { now: "in" | Kind; kinds: Kind[] }) {
  if (!kinds.length) return null;
  const tab = (href: string, label: string, on: boolean) => (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`flex min-h-10 items-center justify-center rounded-md ${on ? "bg-white font-semibold shadow-[0_1px_2px_rgb(23_24_38/0.14)]" : "text-[#645d78] hover:text-ink"}`}
    >
      {label}
    </Link>
  );
  const about = {
    influencer: { label: "Influencer", text: "I create content", Icon: UserRound },
    brand: { label: "Brand", text: "I want to promote my business", Icon: Building2 },
  };
  return (
    <>
      <nav aria-label="Sign in or sign up" className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-[#e9ebf1] p-1">
        {tab("/login", "Sign in", now === "in")}
        {tab(`/join/${now === "in" ? kinds[0] : now}`, "Sign up", now !== "in")}
      </nav>
      {now !== "in" && kinds.length > 1 && (
        <nav aria-label="Sign up as" className="mt-3 grid grid-cols-2 gap-3">
          {kinds.map((k) => {
            const { label, text, Icon } = about[k],
              on = now === k;
            return (
              <Link
                key={k}
                href={`/join/${k}`}
                aria-current={on ? "page" : undefined}
                className={`flex gap-3 rounded-xl border bg-white p-3.5 ${on ? "border-brand outline outline-1 outline-brand" : "border-[#cdd1db] hover:border-field"}`}
              >
                <Icon size={20} aria-hidden className={`mt-0.5 shrink-0 ${on ? "text-brand" : "text-soft"}`} />
                <span className="min-w-0">
                  <span className="block font-semibold">{label}</span>
                  <span className="block text-[0.875rem] leading-snug text-soft">{text}</span>
                </span>
              </Link>
            );
          })}
        </nav>
      )}
    </>
  );
}
export function AuthFrame({
  title,
  children,
  business,
  note,
  tabs,
}: {
  title: string;
  children: React.ReactNode;
  business: string;
  note?: string;
  tabs?: React.ReactNode;
}) {
  return (
    <main className="o-app o-auth grid min-h-dvh max-lg:grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col justify-between bg-accent px-5 py-4 text-on-accent lg:sticky lg:top-0 lg:h-dvh lg:p-12">
        <Link href="/" className="title text-[1.1875rem] lg:text-2xl">
          {business}
        </Link>
        <AuthScene />
      </div>
      <div className="mx-auto flex w-full max-w-[33rem] flex-col justify-center px-4 py-8 lg:py-12">
        <h1 className="title text-[1.75rem]">{title}</h1>
        {note && <p className="mt-1 text-soft">{note}</p>}
        {tabs}
        <div className="panel mt-4 p-5 md:p-7">{children}</div>
      </div>
    </main>
  );
}
