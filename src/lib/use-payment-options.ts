import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { paymentOptionsFn } from "./payments.functions";

/**
 * Whether customers pay through Paystack. `undefined` while loading, so
 * callers can avoid flashing the wrong payment instructions.
 */
export function usePayOnline(): boolean | undefined {
  const optionsFn = useServerFn(paymentOptionsFn);
  const { data } = useQuery({
    queryKey: ["payment-options"],
    queryFn: () => optionsFn(),
    staleTime: 10 * 60_000,
  });
  return data ? data.paystack : undefined;
}
