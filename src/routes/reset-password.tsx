import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import logoAsset from "@/assets/jos-express-logo.png.asset.json";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/reset-password")({
  head: () => privatePage("Reset password"),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Supabase parses the recovery token from the URL hash automatically.
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (error) {
      setError(error.message);
      return;
    }
    navigate({ to: "/auth", replace: true });
  };

  return (
    <div className="min-h-screen bg-secondary px-5 py-10 text-secondary-foreground">
      <div className="mx-auto max-w-md">
        <div className="inline-flex items-center rounded-xl bg-white/95 px-3 py-2 shadow-card">
          <img src={logoAsset.url} alt="Jos Express" className="h-9 w-auto" />
        </div>
        <h1 className="mt-10 font-display text-3xl font-bold tracking-tight">Set a new password</h1>
        <p className="mt-2 text-sm text-secondary-foreground/70">
          Choose a password you haven't used before.
        </p>

        {!ready ? (
          <p className="mt-8 rounded-xl bg-white/10 p-4 text-sm">
            Open the reset link from your email on this device. If you got here by mistake,&nbsp;
            <Link to="/auth" className="font-semibold underline">
              go back to sign in
            </Link>
            .
          </p>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-3">
            <input
              type="password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="New password"
              className="w-full rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-sm outline-none"
            />
            <input
              type="password"
              minLength={8}
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirm password"
              className="w-full rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-sm outline-none"
            />
            {error && (
              <p className="rounded-xl bg-destructive/15 px-3 py-2 text-xs font-medium text-destructive">
                {error}
              </p>
            )}
            <button
              disabled={submitting}
              type="submit"
              className="grid h-12 w-full place-items-center rounded-2xl bg-primary text-sm font-semibold text-primary-foreground shadow-card disabled:opacity-60"
            >
              {submitting ? "Updating…" : "Update password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
