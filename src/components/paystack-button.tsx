import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CreditCard, Loader2 } from "lucide-react";
import { paymentOptionsFn, startPaystackFn, verifyPaystackFn } from "@/lib/payments.functions";
import { formatNGN } from "@/lib/format";
import { requireOnline } from "@/pwa/require-online";
import { track } from "@/lib/analytics";

const INLINE_JS = "https://js.paystack.co/v2/inline.js";
const ATTEMPT_KEY = (ref: string) => `jx.paystack.${ref}`;

type PaystackPopInstance = {
  resumeTransaction(
    accessCode: string,
    cbs: { onSuccess?: () => void; onCancel?: () => void; onError?: (e: unknown) => void },
  ): void;
};
declare global {
  interface Window {
    PaystackPop?: new () => PaystackPopInstance;
  }
}

function loadInline(): Promise<boolean> {
  if (window.PaystackPop) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = INLINE_JS;
    s.async = true;
    s.onload = () => resolve(!!window.PaystackPop);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
    setTimeout(() => resolve(!!window.PaystackPop), 15_000);
  });
}

/** "Pay now" for a held booking. Renders nothing when Paystack is not configured. */
export function PaystackButton({ reference, total }: { reference: string; total: number }) {
  const qc = useQueryClient();
  const options = useServerFn(paymentOptionsFn);
  const start = useServerFn(startPaystackFn);
  const verify = useServerFn(verifyPaystackFn);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const checkedReturn = useRef(false);

  const { data: opts } = useQuery({
    queryKey: ["payment-options"],
    queryFn: () => options(),
    staleTime: 10 * 60_000,
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["public-booking", reference] });

  const confirm = async (txRef: string) => {
    setMsg("Confirming your payment…");
    try {
      const r = await verify({ data: { reference: txRef } });
      setMsg(
        r.status === "success"
          ? null
          : "Payment not confirmed yet. If you were charged, it will show here shortly.",
      );
    } catch {
      setMsg("We couldn't check your payment. If you were charged, it will show here shortly.");
    }
    refresh();
  };

  // Back from Paystack's hosted page (?paid=1): check straight away.
  useEffect(() => {
    if (checkedReturn.current || !opts?.paystack) return;
    if (!new URLSearchParams(window.location.search).has("paid")) return;
    checkedReturn.current = true;
    let txRef = reference;
    try {
      txRef = sessionStorage.getItem(ATTEMPT_KEY(reference)) || reference;
    } catch {
      // storage blocked; the base reference still works for the first attempt
    }
    void confirm(txRef);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts?.paystack, reference]);

  const pay = async () => {
    if (!requireOnline({ action: "pay" })) return;
    // Booking step 2 of 3: payment started.
    track("payment_started", { ref: reference, value: total, currency: "NGN", method: "paystack" });
    setBusy(true);
    setMsg(null);
    try {
      const init = await start({ data: { reference, origin: window.location.origin } });
      if ("alreadyPaid" in init && init.alreadyPaid) {
        refresh();
        return;
      }
      try {
        sessionStorage.setItem(ATTEMPT_KEY(reference), init.reference);
      } catch {
        // ignore
      }
      const ok = await loadInline();
      if (ok && window.PaystackPop && init.accessCode) {
        new window.PaystackPop().resumeTransaction(init.accessCode, {
          onSuccess: () => void confirm(init.reference),
          onCancel: () => setMsg("Payment cancelled. Your seat is still held."),
        });
      } else if (init.authorizationUrl) {
        window.location.href = init.authorizationUrl; // hosted checkout fallback
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not start payment.");
    } finally {
      setBusy(false);
    }
  };

  // Straight from checkout (?pay=1): open Paystack once, without another tap.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current || !opts?.paystack) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("pay")) return;
    autoStarted.current = true;
    url.searchParams.delete("pay");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    void pay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts?.paystack]);

  if (!opts?.paystack) return null;

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={pay}
        disabled={busy}
        className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-primary text-base font-semibold text-primary-foreground shadow-card disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <>
            <CreditCard className="h-5 w-5" /> Pay {formatNGN(total)} now
          </>
        )}
      </button>
      <p className="text-center text-[11px] text-muted-foreground">
        Secured by Paystack. Card, bank transfer or USSD. Your seat is confirmed instantly.
      </p>
      {msg && (
        <p role="status" className="rounded-lg bg-muted px-3 py-2 text-center text-xs">
          {msg}
        </p>
      )}
    </div>
  );
}
