import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { check, getDatabase } from "./database.server";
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

export async function insertAccount(
  fullName: string,
  email: string,
  password: string,
  role: AccountRole,
): Promise<{ id: string; createdAt: string }> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const db = getDatabase();
  check(await db.from("users").insert({
    id, full_name: fullName.trim(), email: email.trim().toLowerCase(),
    password_hash: passwordDigest(password), created_at: now,
  }));
  const { error } = await db.from("user_roles").insert({ id: randomUUID(), user_id: id, role, created_at: now });
  if (error) {
    await db.from("users").delete().eq("id", id);
    check({ data: null, error });
  }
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

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + sessionDays * 24 * 60 * 60 * 1000).toISOString();
  // Set the cookie before awaiting so it is attached to this request's response.
  setResponseHeader("Set-Cookie", `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessionDays * 24 * 60 * 60}${cookieSecureSuffix()}`);
  check(await getDatabase().from("sessions").insert({
    token_hash: hashToken(token), user_id: userId, expires_at: expiresAt, created_at: now.toISOString(),
  }));
}

export async function destroySession(): Promise<void> {
  const token = cookieToken();
  setResponseHeader("Set-Cookie", `${cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${cookieSecureSuffix()}`);
  if (token) check(await getDatabase().from("sessions").delete().eq("token_hash", hashToken(token)));
}

const userColumns = "id, full_name, email, password_hash, user_roles(role), vendors(id, status)";

type UserRow = {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  user_roles: { role: AccountRole } | null;
  vendors: { id: string; status: VendorStatus } | null;
};

function toSessionUser(row: UserRow): SessionUser | null {
  if (!row.user_roles) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.user_roles.role,
    vendorId: row.vendors?.id ?? null,
    vendorStatus: row.vendors?.status ?? null,
  };
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = cookieToken();
  if (!token) return null;
  const db = getDatabase();
  const session = check(await db.from("sessions").select("user_id")
    .eq("token_hash", hashToken(token)).gt("expires_at", new Date().toISOString()).maybeSingle());
  if (!session) return null;
  const row = check(await db.from("users").select(userColumns).eq("id", session.user_id).maybeSingle());
  return row ? toSessionUser(row as unknown as UserRow) : null;
}

export async function signIn(email: string, password: string): Promise<SessionUser> {
  // Emails are stored in lower case.
  const row = check(await getDatabase().from("users").select(userColumns)
    .eq("email", email.trim().toLowerCase()).maybeSingle()) as unknown as UserRow | null;
  const user = row ? toSessionUser(row) : null;
  if (!row || !user || !verifyPassword(password, row.password_hash)) {
    throw new Error("Email or password is incorrect.");
  }
  await createSession(user.id);
  return user;
}
