// The small pieces every part of the in-app demo server shares: what a request looks like once it
// has been read, how a handler answers, and how a refusal is raised.

export type Role = "customer" | "seller";

export interface Req {
  method: string;
  /** The path after /api/v1, without the query, e.g. "/cart/items/". */
  path: string;
  query: Record<string, string>;
  body: Record<string, unknown>;
  /** Who is signed in, from the access token; null for a visitor. */
  role: Role | null;
  /** The pieces of the path that matched `:name` in the route, in order. */
  params: string[];
  headers: Record<string, string>;
}

export interface Reply {
  status?: number;
  body?: unknown;
}

export type Handler = (req: Req) => Reply;

/** A refusal, in the same shape the real server uses: { error: { code, message, fields } }. */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

export function refuse(
  status: number,
  code: string,
  message: string,
  fields: Record<string, string[]> = {},
): never {
  throw new Refusal(status, code, message, fields);
}

export function requireRole(req: Req, role: Role): void {
  if (req.role === null) refuse(401, "not_authenticated", "Sign in to continue.");
  if (req.role !== role) refuse(403, "permission_denied", "You don't have permission to do that.");
}

/** Turns "a=1&b=x%20y" into { a: "1", b: "x y" }. */
export function parseQuery(text: string): Record<string, string> {
  const query: Record<string, string> = {};
  for (const pair of text.split("&")) {
    if (!pair) continue;
    const [name, ...value] = pair.split("=");
    query[decodeURIComponent(name)] = decodeURIComponent(value.join("=").replace(/\+/g, " "));
  }
  return query;
}

export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** The page asked for with ?page= and ?page_size=, wrapped the way the real list endpoints do. */
export function paginate<T>(rows: T[], query: Record<string, string>, defaultSize = 20): Page<T> {
  const size = Math.min(Math.max(Number(query.page_size) || defaultSize, 1), 100);
  const page = Math.max(Number(query.page) || 1, 1);
  const start = (page - 1) * size;
  return {
    count: rows.length,
    next: start + size < rows.length ? `?page=${page + 1}` : null,
    previous: page > 1 ? `?page=${page - 1}` : null,
    results: rows.slice(start, start + size),
  };
}

export const money = (amount: number) => Math.round(amount * 100) / 100;
export const asMoney = (amount: number) => money(amount).toFixed(2);

/** A random id in the usual 8-4-4-4-12 form, which is all the app needs of a UUID. */
export function newId(): string {
  const hex = () => Math.floor(Math.random() * 16).toString(16);
  return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, hex);
}

/** The shop's calendar day (India), as YYYY-MM-DD. */
export function indiaDay(date: Date | string): string {
  const moment = typeof date === "string" ? new Date(date) : date;
  return new Date(moment.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}
