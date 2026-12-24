import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useNavigate } from "react-router-dom";

import Logo from "../components/Logo";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import SelectField from "../components/ui/SelectField";
import TextField from "../components/ui/TextField";
import { useApp } from "../context/AppContext";
import {
  fetchWorkspaceV2,
  loginV2,
  requestAccessV2,
  requestRecoveryV2,
  verifyMfaV2,
} from "../services/auth.service";
import { APP_NAME } from "../utils/constants";

type AuthView = "credentials" | "mfa" | "recovery" | "request-access";

const OTP_LENGTH = 6;

export default function LoginPage() {
  const { setUser } = useApp();
  const navigate = useNavigate();

  const [view, setView] = useState<AuthView>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [resendTimer, setResendTimer] = useState(30);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const [requestRole, setRequestRole] = useState("agent");
  const [workspaceName, setWorkspaceName] = useState(APP_NAME);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchWorkspaceV2()
      .then((ws) => {
        if (active && ws.name) setWorkspaceName(ws.name);
      })
      .catch(() => {
        // Keep APP_NAME fallback when backend is offline
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (view !== "mfa" || resendTimer <= 0) return;
    const id = window.setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [view, resendTimer]);

  function resetFeedback() {
    setError(null);
    setSuccessMessage(null);
  }

  function switchView(next: AuthView) {
    resetFeedback();
    setView(next);
    if (next === "mfa") {
      setOtp(Array(OTP_LENGTH).fill(""));
      setResendTimer(30);
      window.setTimeout(() => otpRefs.current[0]?.focus(), 50);
    }
  }

  async function handleCredentialsSubmit(e: FormEvent) {
    e.preventDefault();
    resetFeedback();

    if (!email.trim() || !password.trim()) {
      setError("Enter your work email and password to continue.");
      return;
    }

    if (!email.includes("@")) {
      setError("Enter a valid work email address.");
      return;
    }

    setSubmitting(true);
    try {
      const challenge = await loginV2(email.trim(), password);
      setChallengeId(challenge.challengeId);
      switchView("mfa");
      setResendTimer(30);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not sign in right now."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleOtpChange(index: number, raw: string) {
    const digit = raw.replace(/\D/g, "").slice(-1);
    const next = [...otp];
    next[index] = digit;
    setOtp(next);
    setError(null);

    if (digit && index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  }

  function handleOtpPaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    const next = Array(OTP_LENGTH).fill("");
    pasted.split("").forEach((ch, i) => {
      next[i] = ch;
    });
    setOtp(next);
    setError(null);
    const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
    otpRefs.current[focusIdx]?.focus();
  }

  async function handleMfaSubmit(e: FormEvent) {
    e.preventDefault();
    resetFeedback();

    const code = otp.join("");
    if (code.length < OTP_LENGTH) {
      setError("Enter the complete 6-digit verification code.");
      return;
    }

    if (!challengeId) {
      setError("Session challenge expired. Please sign in again.");
      return;
    }

    setSubmitting(true);
    try {
      const session = await verifyMfaV2(challengeId, code);
      setUser({
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.roles[0] === "broker_admin" ? "Broker Super Admin" : session.roles[0] === "rm" ? "Relationship Manager" : session.roles[0] ?? "Member",
        roles: session.roles,
        accessScope: session.accessScope,
        csrf: session.csrf,
      });
      navigate(session.home || "/dashboard");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Verification failed."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRecoverySubmit(e: FormEvent) {
    e.preventDefault();
    resetFeedback();

    if (!email.trim() || !email.includes("@")) {
      setError("Enter the work email linked to your broker account.");
      return;
    }

    setSubmitting(true);
    try {
      await requestRecoveryV2(email.trim());
      setSuccessMessage(
        "If an eligible account exists for this email, a single-use password reset link has been sent."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send recovery request."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const handleAccessRequestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();

    if (!email.trim() || !email.includes("@")) {
      setError("Enter a valid work email to request access.");
      return;
    }

    setSubmitting(true);
    try {
      await requestAccessV2(email.trim(), requestRole);
      setSuccessMessage(
        "Access request received. A broker administrator will verify your eligibility before sending an invite."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not submit access request."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="light-only grid min-h-screen bg-[#f8fafc] text-slate-900 lg:h-screen lg:overflow-hidden lg:grid-cols-[1.08fr_1fr]"
      style={{ colorScheme: "light" }}
    >
      {/* Left brand / trust panel */}
      <aside className="auth-panel-surface relative hidden flex-col justify-between overflow-hidden px-10 py-8 text-white lg:flex xl:px-14 xl:py-10">
        <div className="bg-grid-soft pointer-events-none absolute inset-0" />
        <div className="relative z-10 flex items-center justify-between">
          <Logo variant="light" />
          <Badge
            tone="accent"
            className="bg-white/10 text-accent-200 ring-1 ring-white/15"
          >
            Multi-tenant V2
          </Badge>
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-brand-100 ring-1 ring-white/15">
            <Building2 size={14} className="text-accent-300" />
            <span>{workspaceName} Workspace</span>
          </div>
          <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight xl:text-[34px]">
            Isolated broker operations, from quote to settlement.
          </h1>
          <p className="text-sm leading-relaxed text-brand-200">
            Manage leads, motor &amp; health policies, PDF verification,
            commissions, and double-entry payouts inside your dedicated broker
            workspace.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
              <p className="text-xs text-brand-200">Tenant Isolation</p>
              <p className="mt-1 text-sm font-semibold text-white">
                Host-scoped sessions
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
              <p className="text-xs text-brand-200">Audit &amp; Finance</p>
              <p className="mt-1 text-sm font-semibold text-white">
                Immutable journals
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-300">
              Sign-in Flow · Phase 3 UI
            </p>
            <div className="mt-2 flex items-center gap-2 text-xs text-brand-100">
              <span
                className={
                  view === "credentials"
                    ? "font-semibold text-white"
                    : "text-brand-300"
                }
              >
                1. Credentials
              </span>
              <span className="text-white/25">→</span>
              <span
                className={
                  view === "mfa"
                    ? "font-semibold text-white"
                    : "text-brand-300"
                }
              >
                2. MFA Verify
              </span>
              <span className="text-white/25">→</span>
              <span className="text-brand-300">3. Scoped Workspace</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-brand-200">
          <ShieldCheck size={15} className="text-accent-300" />
          <span>MFA-protected access · Role-based field permissions</span>
        </div>
      </aside>

      {/* Right authentication card */}
      <main className="flex flex-col justify-center overflow-y-auto bg-[#f8fafc] px-5 py-6 sm:px-10 lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Logo variant="dark" />
            <Badge tone="info">{workspaceName}</Badge>
          </div>

          <div className="rounded-card border border-slate-200/80 bg-white p-6 shadow-card sm:p-7">
            {view === "credentials" && (
              <>
                <div className="mb-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    {workspaceName}
                  </p>
                  <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                    Sign in to your workspace
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Host-resolved broker access. You will verify with MFA on the
                    next step.
                  </p>
                </div>

                <form
                  onSubmit={handleCredentialsSubmit}
                  className="space-y-3.5"
                  noValidate
                >
                  <TextField
                    label="Work email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    leadingIcon={<Mail size={16} />}
                  />

                  <TextField
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    leadingIcon={<Lock size={16} />}
                    labelAction={
                      <button
                        type="button"
                        onClick={() => switchView("recovery")}
                        className="text-xs font-medium text-brand-600 hover:text-brand-800"
                      >
                        Forgot password?
                      </button>
                    }
                    trailing={
                      <button
                        type="button"
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    }
                  />

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                    >
                      {error}
                    </div>
                  )}

                  <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                    {submitting ? "Checking credentials..." : "Continue to MFA"}
                    <ArrowRight size={16} />
                  </Button>
                </form>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
                  <span>Need workspace access?</span>
                  <button
                    type="button"
                    onClick={() => switchView("request-access")}
                    className="font-semibold text-brand-700 hover:text-brand-900"
                  >
                    Request access
                  </button>
                </div>
              </>
            )}

            {view === "mfa" && (
              <>
                <button
                  type="button"
                  onClick={() => switchView("credentials")}
                  className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  <ArrowLeft size={14} />
                  Back to sign in
                </button>

                <div className="mb-6">
                  <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                    <KeyRound size={20} />
                  </div>
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                    Two-step verification
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                    Enter the 6-digit code from your authenticator app for{" "}
                    <span className="font-medium text-slate-800">{email}</span>.
                  </p>
                </div>

                <form onSubmit={handleMfaSubmit} className="space-y-5" noValidate>
                  <div>
                    <label className="mb-2 block text-[13px] font-medium text-slate-700">
                      Verification code
                    </label>
                    <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                      {otp.map((digit, index) => (
                        <input
                          key={index}
                          ref={(el) => {
                            otpRefs.current[index] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={1}
                          value={digit}
                          aria-label={`Digit ${index + 1}`}
                          onChange={(e) => handleOtpChange(index, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(index, e)}
                          onPaste={handleOtpPaste}
                          className="h-12 w-full rounded-xl border border-slate-200 bg-white text-center text-lg font-semibold tabular-nums text-slate-900 transition-colors hover:border-slate-300 focus:border-brand-400"
                        />
                      ))}
                    </div>
                    <p className="mt-2.5 text-xs text-slate-500">
                      Check the backend console for the 6-digit dev MFA code.
                    </p>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                    >
                      {error}
                    </div>
                  )}

                  <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                    {submitting ? "Verifying..." : "Verify and sign in"}
                    <ArrowRight size={16} />
                  </Button>
                </form>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
                  <span>Challenge expires in 5 min</span>
                  {resendTimer > 0 ? (
                    <span className="tabular-nums text-slate-400">
                      Resend in {resendTimer}s
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setResendTimer(30);
                        setOtp(Array(OTP_LENGTH).fill(""));
                        otpRefs.current[0]?.focus();
                      }}
                      className="font-semibold text-brand-700 hover:text-brand-900"
                    >
                      Resend challenge
                    </button>
                  )}
                </div>
              </>
            )}

            {view === "recovery" && (
              <>
                <button
                  type="button"
                  onClick={() => switchView("credentials")}
                  className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  <ArrowLeft size={14} />
                  Back to sign in
                </button>

                <div className="mb-6">
                  <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-accent-50 text-accent-700 ring-1 ring-accent-200/70">
                    <Mail size={20} />
                  </div>
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                    Reset your password
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                    We will send a single-use recovery link if your email is
                    registered in this broker workspace.
                  </p>
                </div>

                {successMessage ? (
                  <div className="space-y-4">
                    <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-relaxed text-emerald-800">
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                      <span>{successMessage}</span>
                    </div>
                    <Button
                      variant="secondary"
                      size="lg"
                      className="w-full"
                      onClick={() => switchView("credentials")}
                    >
                      Return to sign in
                    </Button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleRecoverySubmit}
                    className="space-y-4"
                    noValidate
                  >
                    <TextField
                      label="Work email"
                      type="email"
                      autoComplete="email"
                      placeholder="name@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      leadingIcon={<Mail size={16} />}
                    />
                    {error && (
                      <div
                        role="alert"
                        className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                      >
                        {error}
                      </div>
                    )}
                    <Button type="submit" size="lg" className="w-full">
                      Send recovery link
                    </Button>
                  </form>
                )}
              </>
            )}

            {view === "request-access" && (
              <>
                <button
                  type="button"
                  onClick={() => switchView("credentials")}
                  className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  <ArrowLeft size={14} />
                  Back to sign in
                </button>

                <div className="mb-6">
                  <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                    <UserPlus size={20} />
                  </div>
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                    Request workspace access
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                    Submit your email and requested role. A broker admin reviews
                    every request before issuing an invite.
                  </p>
                </div>

                {successMessage ? (
                  <div className="space-y-4">
                    <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-relaxed text-emerald-800">
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                      <span>{successMessage}</span>
                    </div>
                    <Button
                      variant="secondary"
                      size="lg"
                      className="w-full"
                      onClick={() => switchView("credentials")}
                    >
                      Return to sign in
                    </Button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleAccessRequestSubmit}
                    className="space-y-4"
                    noValidate
                  >
                    <TextField
                      label="Work email"
                      type="email"
                      autoComplete="email"
                      placeholder="partner@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      leadingIcon={<Mail size={16} />}
                    />
                    <SelectField
                      label="Requested role"
                      value={requestRole}
                      onChange={(e) => setRequestRole(e.target.value)}
                      options={[
                        { label: "Agent / POSP", value: "agent" },
                        { label: "Sub-agent", value: "sub_agent" },
                        { label: "Relationship Manager", value: "rm" },
                        { label: "Backend / MIS Executive", value: "backend" },
                        { label: "Accounts Executive", value: "accounts" },
                      ]}
                    />
                    {error && (
                      <div
                        role="alert"
                        className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                      >
                        {error}
                      </div>
                    )}
                    <Button type="submit" size="lg" className="w-full">
                      Submit access request
                    </Button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
