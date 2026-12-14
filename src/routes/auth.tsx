import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, defaultHomeForRoles } from "@/hooks/use-auth";
import logoAsset from "@/assets/jos-express-logo.png.asset.json";
import { Loader2 } from "lucide-react";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/auth")({
  head: () => privatePage("Sign in"),
  component: AuthPage,
});

function AuthPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // If already signed in, send to the right surface for the user's role.
  useEffect(() => {
    if (!auth.loading && auth.user) {
      const saved = typeof window !== "undefined" ? sessionStorage.getItem("jos.afterAuth") : null;
      if (saved) sessionStorage.removeItem("jos.afterAuth");
      const dest = saved && saved.startsWith("/") ? saved : defaultHomeForRoles(auth.roles);
      navigate({ to: dest as never, replace: true });
    }
  }, [auth.loading, auth.user, auth.roles, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: fullName, phone },
          },
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const forgot = async () => {
    setError(null);
    setInfo(null);
    if (!email) {
      setError("Enter your email above first.");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) setError(error.message);
    else setInfo("Check your email for a reset link.");
  };

  return (
    <div className="min-h-screen bg-secondary text-secondary-foreground">
      <div className="mx-auto max-w-md px-5 pb-12 pt-10">
        <div className="inline-flex items-center rounded-xl bg-white/95 px-3 py-2 shadow-card">
          <img src={logoAsset.url} alt="Jos Express" className="h-9 w-auto" />
        </div>

        <h1 className="mt-10 font-display text-3xl font-bold tracking-tight">
          {mode === "signin" ? "Welcome back" : "Create your account"}
        </h1>
        <p className="mt-2 text-sm text-secondary-foreground/70">
          {mode === "signin"
            ? "Sign in to book trips, send waybills, and view your tickets."
            : "Sign up in seconds. New accounts start as passengers."}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-3">
          {mode === "signup" && (
            <>
              <Field label="Full name">
                <input
                  className="auth-input"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aisha Bello"
                />
              </Field>
              <Field label="Phone">
                <input
                  className="auth-input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+234 80…"
                />
              </Field>
            </>
          )}
          <Field label="Email">
            <input
              className="auth-input"
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </Field>
          <Field label="Password">
            <input
              className="auth-input"
              required
              type="password"
              minLength={8}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
            />
          </Field>

          {error && (
            <p className="rounded-xl bg-destructive/15 px-3 py-2 text-xs font-medium text-destructive">
              {error}
            </p>
          )}
          {info && (
            <p className="rounded-xl bg-success/15 px-3 py-2 text-xs font-medium text-success">
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="grid h-12 w-full place-items-center rounded-2xl bg-primary text-sm font-semibold text-primary-foreground shadow-card disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : mode === "signin" ? (
              "Sign in"
            ) : (
              "Create account"
            )}
          </button>
          {mode === "signup" && (
            <p className="text-center text-[11px] text-secondary-foreground/70">
              By creating an account you agree to our{" "}
              <a href="/terms" target="_blank" rel="noopener" className="underline">
                Terms of Service
              </a>{" "}
              and{" "}
              <a href="/privacy" target="_blank" rel="noopener" className="underline">
                Privacy Policy
              </a>
              .
            </p>
          )}
        </form>

        <div className="mt-4 flex items-center justify-between text-xs text-secondary-foreground/70">
          <button
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            className="font-semibold text-secondary-foreground hover:underline"
          >
            {mode === "signin" ? "Create an account" : "I already have an account"}
          </button>
          {mode === "signin" && (
            <button onClick={forgot} className="hover:underline">
              Forgot password?
            </button>
          )}
        </div>

        <p className="mt-10 text-center text-xs text-secondary-foreground/50">
          <Link to="/" className="hover:underline">
            ← Back to home
          </Link>
        </p>
      </div>

      <style>{`
        .auth-input {
          width: 100%;
          background: rgba(255,255,255,0.08);
          color: inherit;
          border-radius: 0.75rem;
          padding: 0.75rem 1rem;
          font-size: 0.95rem;
          outline: none;
          border: 1px solid rgba(255,255,255,0.12);
        }
        .auth-input::placeholder { color: rgba(255,255,255,0.45); }
        .auth-input:focus { border-color: hsl(var(--primary)); background: rgba(255,255,255,0.12); }
      `}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="block text-xs font-medium uppercase tracking-wider text-secondary-foreground/60">
        {label}
      </span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}
