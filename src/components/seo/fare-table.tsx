// The dated fare table, kept free of app imports so tests can render it.
import {
  isStale,
  longDate,
  naira,
  oldestCheck,
  priceText,
  type MarketFare,
  type RouteContent,
} from "@/lib/seo/content";
/** Dated fare table: market rows plus our own live fare. Warns when stale. */
export function FareTable({
  c,
  filter,
  showTimes = true,
}: {
  c: RouteContent;
  filter?: (f: MarketFare) => boolean;
  showTimes?: boolean;
}) {
  const rows = filter ? c.marketFares.filter(filter) : c.marketFares;
  const checked = oldestCheck(rows);
  const stale = rows.some((f) => isStale(f.checkedAt));
  return (
    <div>
      {stale && (
        <p
          role="status"
          data-testid="stale-fare-warning"
          className="mb-3 rounded-lg bg-warning/15 px-3 py-2 text-xs font-medium text-foreground"
        >
          Some of these prices were last checked more than 45 days ago and may have changed.
        </p>
      )}
      <div className="-mx-4 overflow-x-auto px-4">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th scope="col" className="py-2 pr-3 font-medium">
                Operator
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Vehicle
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Price per seat
              </th>
              {showTimes && (
                <th scope="col" className="py-2 font-medium">
                  Departures
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border bg-primary-soft/60">
              <td className="py-2 pr-3 font-semibold text-foreground">Jos Express</td>
              <td className="py-2 pr-3">5-seater, 4 passengers</td>
              <td className="py-2 pr-3 font-semibold text-foreground">{naira(c.route.fare)}</td>
              {showTimes && (
                <td className="py-2">
                  {c.departureLabel ? `${c.departureLabel} daily, guaranteed` : "Coming soon"}
                </td>
              )}
            </tr>
            {rows.map((f) => (
              <tr key={f.id} className="border-b border-border">
                <td className="py-2 pr-3 text-foreground">{f.operatorName}</td>
                <td className="py-2 pr-3">{f.vehicle}</td>
                <td className="py-2 pr-3">{priceText(f)}</td>
                {showTimes && <td className="py-2">{f.departureTimes ?? "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {checked && (
        <p className="mt-2 text-xs text-muted-foreground">
          Prices checked on {longDate(checked)}. Our own fare is live. Other operators' prices are
          as published or quoted to us on that date.
        </p>
      )}
    </div>
  );
}
