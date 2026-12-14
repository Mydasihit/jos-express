import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { applyRules } from "./pilot.config";
import { getStaffRulesFn } from "./rules.functions";

/** Staff screens: load the internal rules (payout per seat, reserve) into RULES. */
export function useStaffRules() {
  const fn = useServerFn(getStaffRulesFn);
  const q = useQuery({ queryKey: ["staff-rules"], queryFn: () => fn(), staleTime: 60_000 });
  applyRules(q.data);
  return q.data;
}
