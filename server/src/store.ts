import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { Provider } from "./signatures.js";

/** What the capture URL answers with. */
export interface ResponseSettings {
  status: number;
  contentType: string;
  body: string;
  /** Wait this long before answering; handy for testing a sender's timeouts. */
  delayMs: number;
}

export const DEFAULT_RESPONSE: ResponseSettings = {
  status: 200,
  contentType: "application/json",
  body: "",
  delayMs: 0,
};

export interface Inbox {
  id: string;
  name: string;
  createdAt: number;
  requestCount: number;
  lastRequestAt: number | null;
  response: ResponseSettings;
  /** Signature checking, if set up. The secret itself never leaves the server. */
  verify: { provider: Provider; secretHint: string } | null;
}

export interface Verifier {
  provider: Provider;
  secret: string;
}

export interface CapturedRequest {
  id: string;
  inboxId: string;
  receivedAt: number;
  method: string;
  /** Path below the inbox URL, always starting with "/". */
  path: string;
  /** Raw query string without the leading "?". */
  query: string;
  headers: [string, string][];
  /** Body bytes as base64, so binary payloads survive intact. */
  bodyBase64: string;
  bodySize: number;
  contentType: string | null;
  ip: string | null;
}

export type NewRequest = Omit<CapturedRequest, "id" | "receivedAt"> & { receivedAt?: number };

/** Short, URL-safe, unguessable ids (72 bits). */
export function newId(): string {
  return randomBytes(9).toString("base64url");
}

/**
 * All persistence. Uses Node's built-in SQLite, so there is nothing native to
 * compile on install.
 */
export class Store {
  private db: DatabaseSync;

  constructor(
    path: string,
    /** Oldest requests beyond this are deleted, per inbox. */
    readonly maxPerInbox = 500,
  ) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS inboxes (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        response TEXT
      );
      CREATE TABLE IF NOT EXISTS requests (
        id TEXT PRIMARY KEY,
        inbox_id TEXT NOT NULL REFERENCES inboxes(id) ON DELETE CASCADE,
        received_at INTEGER NOT NULL,
        method TEXT NOT NULL,
        path TEXT NOT NULL,
        query TEXT NOT NULL,
        headers TEXT NOT NULL,
        body BLOB NOT NULL,
        body_size INTEGER NOT NULL,
        content_type TEXT,
        ip TEXT
      );
      CREATE INDEX IF NOT EXISTS requests_by_inbox ON requests (inbox_id, received_at DESC);
    `);
    // Added in v0.2; older databases get the column on first start.
    const cols = this.db.prepare("PRAGMA table_info(inboxes)").all() as { name: string }[];
    if (!cols.some((c) => c.name === "verify")) this.db.exec("ALTER TABLE inboxes ADD COLUMN verify TEXT");
  }

  createInbox(name?: string): Inbox {
    const inbox = { id: newId(), name: name?.trim() || "Untitled inbox", createdAt: Date.now() };
    this.db.prepare("INSERT INTO inboxes (id, name, created_at) VALUES (?, ?, ?)").run(inbox.id, inbox.name, inbox.createdAt);
    return { ...inbox, requestCount: 0, lastRequestAt: null, response: { ...DEFAULT_RESPONSE }, verify: null };
  }

  setResponse(id: string, response: ResponseSettings): boolean {
    return this.db.prepare("UPDATE inboxes SET response = ? WHERE id = ?").run(JSON.stringify(response), id).changes > 0;
  }

  setVerifier(id: string, v: Verifier | null): boolean {
    return this.db.prepare("UPDATE inboxes SET verify = ? WHERE id = ?").run(v ? JSON.stringify(v) : null, id).changes > 0;
  }

  getVerifier(id: string): Verifier | null {
    const row = this.db.prepare("SELECT verify FROM inboxes WHERE id = ?").get(id) as { verify: string | null } | undefined;
    return row?.verify ? (JSON.parse(row.verify) as Verifier) : null;
  }

  listInboxes(): Inbox[] {
    const rows = this.db
      .prepare(
        `SELECT i.id, i.name, i.created_at, i.response, i.verify, COUNT(r.id) AS n, MAX(r.received_at) AS last
         FROM inboxes i LEFT JOIN requests r ON r.inbox_id = i.id
         GROUP BY i.id ORDER BY COALESCE(MAX(r.received_at), i.created_at) DESC`,
      )
      .all() as Record<string, unknown>[];
    return rows.map(toInbox);
  }

  getInbox(id: string): Inbox | undefined {
    const row = this.db
      .prepare(
        `SELECT i.id, i.name, i.created_at, i.response, i.verify, COUNT(r.id) AS n, MAX(r.received_at) AS last
         FROM inboxes i LEFT JOIN requests r ON r.inbox_id = i.id
         WHERE i.id = ? GROUP BY i.id`,
      )
      .get(id) as Record<string, unknown> | undefined;
    return row && toInbox(row);
  }

  renameInbox(id: string, name: string): boolean {
    return this.db.prepare("UPDATE inboxes SET name = ? WHERE id = ?").run(name.trim(), id).changes > 0;
  }

  deleteInbox(id: string): boolean {
    return this.db.prepare("DELETE FROM inboxes WHERE id = ?").run(id).changes > 0;
  }

  addRequest(r: NewRequest): CapturedRequest {
    const saved: CapturedRequest = { ...r, id: newId(), receivedAt: r.receivedAt ?? Date.now() };
    this.db
      .prepare(
        `INSERT INTO requests (id, inbox_id, received_at, method, path, query, headers, body, body_size, content_type, ip)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        saved.id,
        saved.inboxId,
        saved.receivedAt,
        saved.method,
        saved.path,
        saved.query,
        JSON.stringify(saved.headers),
        Buffer.from(saved.bodyBase64, "base64"),
        saved.bodySize,
        saved.contentType,
        saved.ip,
      );
    // Keep only the newest maxPerInbox requests.
    this.db
      .prepare(
        `DELETE FROM requests WHERE inbox_id = ? AND id NOT IN (
           SELECT id FROM requests WHERE inbox_id = ? ORDER BY received_at DESC, rowid DESC LIMIT ?)`,
      )
      .run(saved.inboxId, saved.inboxId, this.maxPerInbox);
    return saved;
  }

  /**
   * Newest first. `before` is a receivedAt cursor for paging. `q` matches
   * (case-insensitively, as a plain substring) the path, query, method,
   * headers or body text.
   */
  listRequests(inboxId: string, limit = 50, before?: number, q?: string): CapturedRequest[] {
    const where = ["inbox_id = ?"];
    const args: (string | number)[] = [inboxId];
    if (before !== undefined) {
      where.push("received_at < ?");
      args.push(before);
    }
    if (q?.trim()) {
      // Escape LIKE's wildcards so "100%" means the text "100%".
      const like = `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`;
      const cols = ["path", "query", "method", "headers", "CAST(body AS TEXT)"];
      where.push(`(${cols.map((col) => `${col} LIKE ? ESCAPE '\\'`).join(" OR ")})`);
      args.push(...cols.map(() => like));
    }
    const rows = this.db
      .prepare(`SELECT * FROM requests WHERE ${where.join(" AND ")} ORDER BY received_at DESC, rowid DESC LIMIT ?`)
      .all(...args, limit) as Record<string, unknown>[];
    return rows.map(toRequest);
  }

  getRequest(id: string): CapturedRequest | undefined {
    const row = this.db.prepare("SELECT * FROM requests WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    return row && toRequest(row);
  }

  deleteRequest(id: string): boolean {
    return this.db.prepare("DELETE FROM requests WHERE id = ?").run(id).changes > 0;
  }

  clearInbox(inboxId: string): number {
    return Number(this.db.prepare("DELETE FROM requests WHERE inbox_id = ?").run(inboxId).changes);
  }

  close(): void {
    this.db.close();
  }
}

function toInbox(row: Record<string, unknown>): Inbox {
  return {
    id: String(row.id),
    name: String(row.name),
    createdAt: Number(row.created_at),
    requestCount: Number(row.n ?? 0),
    lastRequestAt: row.last == null ? null : Number(row.last),
    response: row.response == null ? { ...DEFAULT_RESPONSE } : { ...DEFAULT_RESPONSE, ...JSON.parse(String(row.response)) },
    verify: row.verify == null ? null : publicVerifier(JSON.parse(String(row.verify)) as Verifier),
  };
}

/** Enough to recognise which secret is set ("…3f9a"), not enough to use it. */
function publicVerifier(v: Verifier) {
  return { provider: v.provider, secretHint: `…${v.secret.slice(-4)}` };
}

function toRequest(row: Record<string, unknown>): CapturedRequest {
  return {
    id: String(row.id),
    inboxId: String(row.inbox_id),
    receivedAt: Number(row.received_at),
    method: String(row.method),
    path: String(row.path),
    query: String(row.query),
    headers: JSON.parse(String(row.headers)) as [string, string][],
    bodyBase64: Buffer.from(row.body as Uint8Array).toString("base64"),
    bodySize: Number(row.body_size),
    contentType: row.content_type == null ? null : String(row.content_type),
    ip: row.ip == null ? null : String(row.ip),
  };
}
