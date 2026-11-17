import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api, ApiError, type Envelope } from "../lib/api";

// Staff sign-in with two-step verification (TOTP). Steps:
//   credentials → code            (MFA already on)
//   credentials → setup → codes   (MFA required, first sign-in)
//   credentials                   (MFA optional and off — development only)
// No session exists until the last step succeeds; the server enforces this.

interface LoginChallenge {
  mfaRequired?: boolean;
  mfaEnrollmentRequired?: boolean;
  challengeToken?: string;
}
interface Enrollment {
  secret: string;
  otpauthUri: string;
}

type Step =
  | { kind: "credentials" }
  | { kind: "code"; token: string }
  | { kind: "enroll"; token: string; enrollment: Enrollment | null }
  | { kind: "recovery"; codes: string[] };

export default function StaffSignIn({ onSignedIn, dark = false }: { onSignedIn: () => void; dark?: boolean }) {
  const [step, setStep] = useState<Step>({ kind: "credentials" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");

  const card = dark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200";
  const label = dark ? "text-slate-300" : "text-slate-700";
  const muted = dark ? "text-slate-400" : "text-slate-500";
  const input = dark
    ? "w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-brand-500 focus:ring-2 focus:ring-brand-900 outline-none"
    : "input";
  const button =
    "w-full bg-brand-600 text-white font-semibold py-2.5 rounded-full hover:bg-brand-700 disabled:bg-slate-300 disabled:text-slate-600";

  const login = useMutation({
    mutationFn: () => api.post<Envelope<LoginChallenge>>("/api/v1/staff/login", { email, password }),
    onSuccess: async (res) => {
      const d = res.data;
      setCode("");
      if (d.mfaRequired && d.challengeToken) setStep({ kind: "code", token: d.challengeToken });
      else if (d.mfaEnrollmentRequired && d.challengeToken) {
        const token = d.challengeToken;
        setStep({ kind: "enroll", token, enrollment: null });
        const e = await api.post<Envelope<Enrollment>>("/api/v1/staff/login/mfa/enroll/start", { challengeToken: token });
        setStep({ kind: "enroll", token, enrollment: e.data });
      } else onSignedIn();
    },
  });
  const verify = useMutation({
    mutationFn: (token: string) => api.post("/api/v1/staff/login/mfa", { challengeToken: token, code }),
    onSuccess: () => onSignedIn(),
  });
  const enroll = useMutation({
    mutationFn: (token: string) =>
      api.post<Envelope<{ recoveryCodes: string[] }>>("/api/v1/staff/login/mfa/enroll/finish", { challengeToken: token, code }),
    onSuccess: (res) => setStep({ kind: "recovery", codes: res.data.recoveryCodes }),
  });

  const error = [login, verify, enroll].find((m) => m.isError)?.error;
  const errorText = error ? (error instanceof ApiError ? error.message : "Sign in failed.") : null;
  const restart = error instanceof ApiError && /expired/i.test(error.message);

  const codeField = (
    <label className="block">
      <span className={`block text-sm font-medium mb-1 ${label}`}>6-digit code</span>
      <input
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value)}
        className={`${input} tracking-[0.3em] tabular`}
        maxLength={11}
      />
    </label>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (step.kind === "credentials") login.mutate();
        else if (step.kind === "code") verify.mutate(step.token);
        else if (step.kind === "enroll") enroll.mutate(step.token);
        else onSignedIn();
      }}
      className={`border rounded-2xl p-5 space-y-4 ${card}`}
    >
      {step.kind === "credentials" && (
        <>
          <label className="block">
            <span className={`block text-sm font-medium mb-1 ${label}`}>Email</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} autoComplete="username" />
          </label>
          <label className="block">
            <span className={`block text-sm font-medium mb-1 ${label}`}>Password</span>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className={input} autoComplete="current-password" />
          </label>
        </>
      )}

      {step.kind === "code" && (
        <>
          <p className={`text-sm ${muted}`}>
            Enter the code from your authenticator app. If you don't have your phone, enter one of your recovery codes.
          </p>
          {codeField}
        </>
      )}

      {step.kind === "enroll" && (
        <>
          <p className={`text-sm ${muted}`}>
            Two-step verification is required for staff accounts. Add this account to an authenticator app (for example
            Google Authenticator, Microsoft Authenticator or 1Password) using the setup key, then enter the code it shows.
          </p>
          {step.enrollment ? (
            <div className={`rounded-xl border p-3 text-sm ${dark ? "border-slate-700" : "border-slate-200"}`}>
              <span className={`block text-xs ${muted}`}>Setup key</span>
              <code className={`block break-all font-mono text-base ${dark ? "text-white" : "text-slate-900"}`}>
                {step.enrollment.secret.match(/.{1,4}/g)?.join(" ")}
              </code>
              <a href={step.enrollment.otpauthUri} className="mt-2 inline-block text-xs font-medium text-brand-600 underline">
                Open in authenticator app (on this device)
              </a>
            </div>
          ) : (
            <p className={`text-sm ${muted}`}>Preparing setup…</p>
          )}
          {codeField}
        </>
      )}

      {step.kind === "recovery" && (
        <>
          <p className={`text-sm ${muted}`}>
            Two-step verification is on. Save these recovery codes somewhere safe. Each works once if you lose your phone.
            They will not be shown again.
          </p>
          <ul className={`grid grid-cols-2 gap-2 font-mono text-sm ${dark ? "text-white" : "text-slate-900"}`}>
            {step.codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}

      {errorText && (
        <p className={`text-sm ${dark ? "text-red-400" : "text-red-600"}`} role="alert">
          {errorText}
        </p>
      )}
      {restart ? (
        <button
          type="button"
          className={button}
          onClick={() => {
            [login, verify, enroll].forEach((m) => m.reset());
            setStep({ kind: "credentials" });
          }}
        >
          Start again
        </button>
      ) : (
        <button type="submit" disabled={login.isPending || verify.isPending || enroll.isPending} className={button}>
          {step.kind === "credentials"
            ? login.isPending
              ? "Signing in…"
              : "Sign in"
            : step.kind === "recovery"
              ? "I've saved them — continue"
              : verify.isPending || enroll.isPending
                ? "Checking…"
                : "Verify"}
        </button>
      )}
    </form>
  );
}
