import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { getDatabase } from "./database.server";
import type { AccountRole } from "./marketplace-rules";
import type { SessionUser, VendorStatus } from "./marketplace.types";

const cookieName = "local_loop_session";
const sessionDays = 30;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function passwordDigest(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function insertAccount(
  fullName: string,
  email: string,
  password: string,
  role: AccountRole,
): { id: string; createdAt: string } {
  const id = randomUUID();
  const now = new Date().toISOString();
  const db = getDatabase();
  db.prepare("INSERT INTO users (id, full_name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, fullName.trim(), email.trim().toLowerCase(), passwordDigest(password), now);
  db.prepare("INSERT INTO user_roles (id, user_id, role, created_at) VALUES (?, ?, ?, ?)")
    .run(randomUUID(), id, role, now);
  return { id, createdAt: now };
}

function cookieToken(): string | null {
  const cookies = getRequestHeader("cookie") ?? "";
  const value = cookies.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  return value ? decodeURIComponent(value.slice(cookieName.length + 1)) : null;
}

function cookieSecureSuffix(): string {
  return getRequestHeader("x-forwarded-proto") === "https" ? "; Secure" : "";
}

export function createSession(userId: string): void {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + sessionDays * 24 * 60 * 60 * 1000).toISOString();
  getDatabase().prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .run(hashToken(token), userId, expiresAt, now.toISOString());
  setResponseHeader("Set-Cookie", `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessionDays * 24 * 60 * 60}${cookieSecureSuffix()}`);
}

export function destroySession(): void {
  const token = cookieToken();
  if (token) getDatabase().prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
  setResponseHeader("Set-Cookie", `${cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${cookieSecureSuffix()}`);
}

export function getCurrentUser(): SessionUser | null {
  const token = cookieToken();
  if (!token) return null;
  const row = getDatabase().prepare(`
    SELECT users.id AS id, users.full_name AS fullName, users.email AS email,
      user_roles.role AS role, vendors.id AS vendorId, vendors.status AS vendorStatus
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    JOIN user_roles ON user_roles.user_id = users.id
    LEFT JOIN vendors ON vendors.user_id = users.id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(hashToken(token), new Date().toISOString()) as {
    id: string;
    fullName: string;
    email: string;
    role: AccountRole;
    vendorId: string | null;
    vendorStatus: VendorStatus | null;
  } | undefined;
  return row ?? null;
}

export function signIn(email: string, password: string): SessionUser {
  const db = getDatabase();
  const row = db.prepare(`
    SELECT users.id, users.full_name AS fullName, users.email, users.password_hash AS passwordHash,
      user_roles.role AS role, vendors.id AS vendorId, vendors.status AS vendorStatus
    FROM users
    JOIN user_roles ON user_roles.user_id = users.id
    LEFT JOIN vendors ON vendors.user_id = users.id
    WHERE users.email = ? COLLATE NOCASE
  `).get(email.trim()) as {
    id: string;
    fullName: string;
    email: string;
    passwordHash: string;
    role: AccountRole;
    vendorId: string | null;
    vendorStatus: VendorStatus | null;
  } | undefined;
  if (!row || !verifyPassword(password, row.passwordHash)) {
    throw new Error("Email or password is incorrect.");
  }
  createSession(row.id);
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    role: row.role,
    vendorId: row.vendorId,
    vendorStatus: row.vendorStatus,
  };
}