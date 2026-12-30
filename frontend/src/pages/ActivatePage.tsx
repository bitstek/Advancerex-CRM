import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import Logo from "../components/Logo";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import TextField from "../components/ui/TextField";
import { activateInviteV2 } from "../services/auth.service";

export default function ActivatePage() {
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get("token")?.trim() ?? "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activated, setActivated] = useState<{
    email: string;
    brokerSlug: string;
  } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!inviteToken.trim()) {
      setError("Paste your invitation token or open the full invite link.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await activateInviteV2(inviteToken.trim(), password);
      setActivated({ email: res.email, brokerSlug: res.brokerSlug });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not activate invitation."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="light-only flex min-h-screen flex-col justify-center bg-[#f8fafc] px-5 py-10 text-slate-900"
      style={{ colorScheme: "light" }}
    >
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Logo variant="dark" />
          <Badge tone="accent">Invite Activation</Badge>
        </div>

        <div className="rounded-card border border-slate-200/80 bg-white p-6 shadow-card sm:p-8">
          {activated ? (
            <div className="space-y-4">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <CheckCircle2 size={22} />
              </div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">
                Account activated
              </h1>
              <p className="text-sm leading-relaxed text-slate-600">
                Your account{" "}
                <span className="font-semibold text-slate-900">
                  {activated.email}
                </span>{" "}
                and workspace{" "}
                <span className="font-mono font-semibold text-slate-900">
                  {activated.brokerSlug}
                </span>{" "}
                are now active.
              </p>
              <Link to="/login" className="block">
                <Button size="lg" className="w-full">
                  Go to sign in
                  <ArrowRight size={16} />
                </Button>
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-5">
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF5FF] text-[#1E4D8C]">
                  <ShieldCheck size={20} />
                </div>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                  Activate your account
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Set your password to consume your single-use invitation and
                  activate your workspace.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <TextField
                  label="Create password"
                  type="password"
                  placeholder="Minimum 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  leadingIcon={<Lock size={16} />}
                />
                <TextField
                  label="Confirm password"
                  type="password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  leadingIcon={<Lock size={16} />}
                />

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                  >
                    {error}
                  </div>
                )}

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={submitting}
                >
                  {submitting ? "Activating..." : "Activate account"}
                  <ArrowRight size={16} />
                </Button>
              </form>

              <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
                Already activated?{" "}
                <Link
                  to="/login"
                  className="font-semibold text-[#1E4D8C] hover:underline"
                >
                  Sign in
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
