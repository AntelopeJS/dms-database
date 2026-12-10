import { createHmac } from "node:crypto";
import { GetModel } from "@antelopejs/interface-database-decorators";
import { SessionModel, UserModel } from "@antelopejs/interface-dms/auth/db";
import { DEFAULT_TENANT_ID } from "@antelopejs/interface-dms/constants";
import { RoleModel, TenantMemberModel } from "@antelopejs/interface-dms/db";
import { JWT_SECRET } from "./jwtSecret";
import type { JsonValue } from "../types/json";

/** An owner signed in to the test DMS: the bearer token its requests send, and how to sign out. */
export interface OwnerSession {
  token: string;
  remove(): Promise<void>;
}

/** Creates an owner and a session, and signs an access token for them with the harness's JWT secret. */
export function createOwnerSession(email: string): Promise<OwnerSession> {
  return createSession(email, true);
}

/** Creates a member who is not the owner, and a session, signed the same way. */
export function createMemberSession(email: string): Promise<OwnerSession> {
  return createSession(email, false);
}

/**
 * Creates a member of the default tenant whose role grants `permissions`, each stored with the ids it sits under
 * (`modules.database.work` also grants `modules` and `modules.database`), as the DMS roles editor stores them.
 */
export async function createMemberWithRole(
  email: string,
  permissions: readonly string[],
): Promise<OwnerSession> {
  const { userId, ...session } = await createSession(email, false);
  const roles = GetModel(RoleModel, DEFAULT_TENANT_ID);
  const members = GetModel(TenantMemberModel, DEFAULT_TENANT_ID);
  const granted = permissions.flatMap((id) =>
    id
      .split(".")
      .map((_, index, segments) => segments.slice(0, index + 1).join(".")),
  );
  const [roleId] = await roles.insert({
    name: `${email} role`,
    permissions: [...new Set(granted)],
  });
  const [memberId] = await members.insert({
    userId,
    roleIds: roleId === undefined ? [] : [roleId],
    isTenantOwner: false,
    invitedBy: null,
  });
  return {
    token: session.token,
    async remove() {
      if (memberId !== undefined) await members.delete(memberId);
      if (roleId !== undefined) await roles.delete(roleId);
      await session.remove();
    },
  };
}

async function createSession(
  email: string,
  owner: boolean,
): Promise<OwnerSession & { userId: string }> {
  const users = GetModel(UserModel);
  const sessions = GetModel(SessionModel);
  const now = new Date();
  const authKey = `${email}-key`;
  const [userId] = await users.insert({
    email,
    name: email,
    authKey,
    isValidated: true,
    owner,
    language: "en",
    createdAt: now,
    updatedAt: now,
  });
  const [sessionId] = await sessions.insert({
    userId,
    userAgent: "",
    ip: "",
    browser: "Unknown",
    os: "Unknown",
    deviceType: "desktop",
    location: "",
    createdAt: now,
    lastActiveAt: now,
  });
  const encode = (value: JsonValue) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + 300;
  const key = createHmac("sha256", `1:${authKey}:${JWT_SECRET}`)
    .update(
      JSON.stringify([
        userId,
        "access",
        DEFAULT_TENANT_ID,
        sessionId,
        null,
        iat,
        exp,
      ]),
    )
    .digest("base64url");
  const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    id: userId,
    tenantId: DEFAULT_TENANT_ID,
    sessionId,
    purpose: "access",
    iat,
    exp,
    key,
  })}`;
  const signature = createHmac("sha256", `2:${JWT_SECRET}`)
    .update(unsigned)
    .digest("base64url");
  return {
    userId,
    token: `${unsigned}.${signature}`,
    async remove() {
      await sessions.delete(sessionId);
      await users.delete(userId);
    },
  };
}
