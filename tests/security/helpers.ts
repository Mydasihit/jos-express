import type { Client, QueryResult, QueryResultRow } from "pg";

/**
 * Run `fn` inside a transaction that impersonates a Supabase role so
 * that RLS policies referencing `auth.uid()` / `auth.role()` behave
 * exactly the way PostgREST would evaluate them for a real request.
 *
 * The transaction is always rolled back — tests never mutate shared
 * fixture data. Pass a mutating query and inspect its result inside
 * the callback; the row disappears when we return.
 */
export async function asRole<T>(
  client: Client,
  opts: { role: "anon" | "authenticated" | "service_role"; userId?: string },
  fn: (tx: TxLike) => Promise<T>,
): Promise<T> {
  await client.query("begin");
  try {
    const claims = opts.userId
      ? JSON.stringify({ sub: opts.userId, role: opts.role })
      : JSON.stringify({ role: opts.role });
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
    if (opts.userId) {
      await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [opts.userId]);
    }
    await client.query(`select set_config('role', $1, true)`, [opts.role]);
    await client.query(`set local role ${opts.role}`);
    const tx: TxLike = {
      query: (text, params) => client.query(text, params),
    };
    return await fn(tx);
  } finally {
    await client.query("rollback");
  }
}

export type TxLike = {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<R>>;
};

/**
 * Convenience: run a SELECT as the given role and return the rowcount.
 * Useful for the common assertion "role X can/cannot see row Y".
 */
export async function countAsRole(
  client: Client,
  opts: Parameters<typeof asRole>[1],
  sql: string,
  params: unknown[] = [],
): Promise<number> {
  return asRole(client, opts, async (tx) => {
    const res = await tx.query(sql, params);
    return res.rowCount ?? 0;
  });
}

/**
 * Convenience: assert that a write attempted as the given role is
 * blocked by RLS. Returns the error message so tests can spot-check.
 */
export async function expectWriteBlocked(
  client: Client,
  opts: Parameters<typeof asRole>[1],
  sql: string,
  params: unknown[] = [],
): Promise<string> {
  return asRole(client, opts, async (tx) => {
    try {
      await tx.query(sql, params);
    } catch (err) {
      return (err as Error).message;
    }
    throw new Error("expected write to be blocked by RLS but it succeeded");
  });
}
