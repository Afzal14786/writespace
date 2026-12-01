import { eq } from "drizzle-orm";

import {
  authChallenges,
  authIdentities,
  authSessions,
  refreshTokens,
  securityEvents,
  waitlistSubscribers,
} from "../../db/schema";

import type { NewAuthChallenge } from "../../db/schema/auth-challenges";
import type { NewAuthIdentity } from "../../db/schema/auth-identities";
import type { NewAuthSession } from "../../db/schema/auth-sessions";
import type { NewSecurityEvent } from "../../db/schema/security-events";
import {
  SECURITY_EVENT_OUTCOMES,
  SECURITY_EVENT_TYPES,
} from "@modules/sessions/security-event.repository";

import { DEMO_USERS, seedSha256, seedUuid } from "./seed-data";
import {
  ALL_SEED_USERS,
  DAY_MS,
  DELETED_USER,
  HOUR_MS,
  LIFECYCLE_USERS,
  SEED_NOW_MS,
  SUSPENDED_PENDING_USER,
  SUSPENDED_TIMED_USER,
} from "./seed-lifecycle-data";
import type { SeedTransaction } from "./seed-types";

/**
 * Seeds authentication identities, durable sessions, rotated refresh-token
 * chains, challenge history across all 6 challenge purposes, security audit
 * events, and waitlist subscribers.
 *
 * Security invariants enforced in seed fixtures:
 * - Active demo users receive active sessions and rotated refresh tokens.
 * - Suspended, banned, and deleted users receive strictly revoked historical
 *   sessions and zero active refresh tokens.
 * - Zero plaintext secrets or raw OTPs are written; only deterministic SHA-256
 *   digests are persisted.
 */
export async function seedAuthAndWaitlist(
  tx: SeedTransaction,
  passwordHashByUserId: Map<string, string>,
) {
  const now = SEED_NOW_MS;

  // 1. Auth Identities (password for all 16 users + OAuth identities where enabled)
  const identityRows: NewAuthIdentity[] = [];

  for (const user of ALL_SEED_USERS) {
    const passwordHash = passwordHashByUserId.get(user.id);
    if (!passwordHash) {
      throw new Error(`Missing password hash for seeded user ${user.username}`);
    }

    identityRows.push({
      id: seedUuid(`identity:password:${user.id}`),
      userId: user.id,
      provider: "password",
      providerSubject: null,
      passwordHash,
      lastUsedAt: new Date(now - 2 * HOUR_MS),
      createdAt: user.createdAt,
      updatedAt: user.createdAt,
    });

    if (user.googleAuth) {
      identityRows.push({
        id: seedUuid(`identity:google:${user.id}`),
        userId: user.id,
        provider: "google",
        providerSubject: `google-demo-sub-${user.username}`,
        passwordHash: null,
        lastUsedAt: new Date(now - 12 * HOUR_MS),
        createdAt: user.createdAt,
        updatedAt: user.createdAt,
      });
    }

    if (user.githubAuth) {
      identityRows.push({
        id: seedUuid(`identity:github:${user.id}`),
        userId: user.id,
        provider: "github",
        providerSubject: `github-demo-sub-${user.username}`,
        passwordHash: null,
        lastUsedAt: new Date(now - 24 * HOUR_MS),
        createdAt: user.createdAt,
        updatedAt: user.createdAt,
      });
    }
  }

  await tx.insert(authIdentities).values(identityRows).onConflictDoNothing();

  // 2. Auth Sessions
  // Active demo users get active web sessions (+ multi-device & revoked history for top 3).
  const sessionRows: NewAuthSession[] = [];
  const activeSessionIds: Array<{
    sessionId: string;
    userId: string;
    createdAt: Date;
  }> = [];

  for (const [index, user] of DEMO_USERS.entries()) {
    const webSessionId = seedUuid(`session:web:${user.id}`);
    const createdAt = new Date(now - (index + 1) * DAY_MS);

    sessionRows.push({
      id: webSessionId,
      userId: user.id,
      clientType: "web",
      platform: index % 2 === 0 ? "macOS" : "Linux",
      deviceLabel:
        index % 2 === 0
          ? "Chrome on MacBook Pro"
          : "Firefox on Ubuntu Workstation",
      userAgentSummary:
        index % 2 === 0
          ? "Chrome 131 / macOS 15"
          : "Firefox 132 / Ubuntu 24.04",
      firstIp: `198.51.100.${10 + index}`,
      lastIp: `198.51.100.${10 + index}`,
      authTime: createdAt,
      authMethods: ["password"],
      assuranceLevel: 1,
      createdAt,
      lastSeenAt: new Date(now - (index + 1) * HOUR_MS),
      lastRefreshAt: new Date(now - (index + 2) * HOUR_MS),
      idleExpiresAt: new Date(now + 7 * DAY_MS),
      absoluteExpiresAt: new Date(now + 30 * DAY_MS),
      revokedAt: null,
      revokeReason: null,
    });

    activeSessionIds.push({
      sessionId: webSessionId,
      userId: user.id,
      createdAt,
    });

    if (index < 3) {
      // Second active session (mobile/native) so the Active Sessions UI shows multiple devices.
      const nativeSessionId = seedUuid(`session:native:${user.id}`);
      const nativeCreatedAt = new Date(now - 3 * DAY_MS);

      sessionRows.push({
        id: nativeSessionId,
        userId: user.id,
        clientType: "native",
        platform: "iOS",
        deviceLabel: "Writespace iOS Companion",
        userAgentSummary: "Writespace/1.0 iOS 18",
        firstIp: `203.0.113.${20 + index}`,
        lastIp: `203.0.113.${20 + index}`,
        authTime: nativeCreatedAt,
        authMethods: user.googleAuth ? ["google"] : ["password"],
        assuranceLevel: 1,
        createdAt: nativeCreatedAt,
        lastSeenAt: new Date(now - 5 * HOUR_MS),
        lastRefreshAt: new Date(now - 6 * HOUR_MS),
        idleExpiresAt: new Date(now + 10 * DAY_MS),
        absoluteExpiresAt: new Date(now + 30 * DAY_MS),
        revokedAt: null,
        revokeReason: null,
      });

      activeSessionIds.push({
        sessionId: nativeSessionId,
        userId: user.id,
        createdAt: nativeCreatedAt,
      });

      // Historical revoked session
      const revokedCreatedAt = new Date(now - 20 * DAY_MS);
      sessionRows.push({
        id: seedUuid(`session:revoked:${user.id}`),
        userId: user.id,
        clientType: "web",
        platform: "Windows",
        deviceLabel: "Edge on Windows 11",
        userAgentSummary: "Edge 130 / Windows 11",
        firstIp: `192.0.2.${40 + index}`,
        lastIp: `192.0.2.${40 + index}`,
        authTime: revokedCreatedAt,
        authMethods: ["password"],
        assuranceLevel: 1,
        createdAt: revokedCreatedAt,
        lastSeenAt: new Date(now - 18 * DAY_MS),
        lastRefreshAt: new Date(now - 18 * DAY_MS),
        idleExpiresAt: new Date(now - 10 * DAY_MS),
        absoluteExpiresAt: new Date(now - 5 * DAY_MS),
        revokedAt: new Date(now - 18 * DAY_MS),
        revokeReason: "user_logout",
      });
    }
  }

  // Non-active lifecycle users receive only historical revoked sessions.
  for (const [index, user] of LIFECYCLE_USERS.entries()) {
    const createdAt = new Date(user.statusUpdatedAt.getTime() - 10 * DAY_MS);

    sessionRows.push({
      id: seedUuid(`session:lifecycle-revoked:${user.id}`),
      userId: user.id,
      clientType: "web",
      platform: "Linux",
      deviceLabel: "Chrome on Linux",
      userAgentSummary: "Chrome 131 / Linux",
      firstIp: `198.51.100.${80 + index}`,
      lastIp: `198.51.100.${80 + index}`,
      authTime: createdAt,
      authMethods: ["password"],
      assuranceLevel: 1,
      createdAt,
      lastSeenAt: new Date(user.statusUpdatedAt.getTime() - HOUR_MS),
      lastRefreshAt: new Date(user.statusUpdatedAt.getTime() - 2 * HOUR_MS),
      idleExpiresAt: new Date(user.statusUpdatedAt.getTime() + 7 * DAY_MS),
      absoluteExpiresAt: new Date(user.statusUpdatedAt.getTime() + 30 * DAY_MS),
      revokedAt: user.statusUpdatedAt,
      revokeReason: user.sessionRevokeReason,
    });
  }

  await tx.insert(authSessions).values(sessionRows).onConflictDoNothing();

  // 3. Refresh Tokens (1 consumed parent -> 1 active rotated successor per active session)
  let refreshTokenCount = 0;

  for (const session of activeSessionIds) {
    const parentId = seedUuid(`refresh:parent:${session.sessionId}`);
    const currentId = seedUuid(`refresh:current:${session.sessionId}`);

    const parentIssuedAt = session.createdAt;
    const currentIssuedAt = new Date(now - 2 * HOUR_MS);

    await tx.insert(refreshTokens).values({
      id: parentId,
      sessionId: session.sessionId,
      tokenHash: seedSha256(`seed-refresh-parent:${session.sessionId}`),
      parentTokenId: null,
      replacedByTokenId: null,
      issuedAt: parentIssuedAt,
      expiresAt: new Date(parentIssuedAt.getTime() + 14 * DAY_MS),
      consumedAt: currentIssuedAt,
      revokedAt: null,
      reuseDetectedAt: null,
      createdAt: parentIssuedAt,
    });

    await tx.insert(refreshTokens).values({
      id: currentId,
      sessionId: session.sessionId,
      tokenHash: seedSha256(`seed-refresh-current:${session.sessionId}`),
      parentTokenId: parentId,
      replacedByTokenId: null,
      issuedAt: currentIssuedAt,
      expiresAt: new Date(currentIssuedAt.getTime() + 14 * DAY_MS),
      consumedAt: null,
      revokedAt: null,
      reuseDetectedAt: null,
      createdAt: currentIssuedAt,
    });

    await tx
      .update(refreshTokens)
      .set({ replacedByTokenId: currentId })
      .where(eq(refreshTokens.id, parentId));

    refreshTokenCount += 2;
  }

  // 4. Auth Challenges (covers all 6 schema-supported challenge purposes)
  const baseChallengePurposes = [
    "registration",
    "email_verification",
    "password_reset",
    "email_change",
  ] as const;

  const challengeRows: NewAuthChallenge[] = DEMO_USERS.slice(0, 8).map(
    (user, index) => {
      const purpose =
        baseChallengePurposes[index % baseChallengePurposes.length];
      const createdAt = new Date(now - (15 - index) * DAY_MS);
      const isConsumed = index % 2 === 0;

      return {
        id: seedUuid(`challenge:${user.id}:${purpose}`),
        userId: purpose === "registration" ? null : user.id,
        purpose,
        targetEmail: user.email,
        secretHash: seedSha256(`seed-challenge-secret:${user.id}:${purpose}`),
        attempts: isConsumed ? 1 : 2,
        maxAttempts: 5,
        expiresAt: new Date(createdAt.getTime() + 15 * 60 * 1000),
        consumedAt: isConsumed
          ? new Date(createdAt.getTime() + 3 * 60 * 1000)
          : null,
        revokedAt: isConsumed
          ? null
          : new Date(createdAt.getTime() + 10 * 60 * 1000),
        createdAt,
      };
    },
  );

  // Add consumed `account_appeal` and `account_deletion` OTP challenges for lifecycle parity.
  const appealChallengeCreatedAt = new Date(
    SUSPENDED_PENDING_USER.statusUpdatedAt.getTime() + 18 * HOUR_MS,
  );
  const deletionChallengeCreatedAt = new Date(
    DELETED_USER.statusUpdatedAt.getTime() - 5 * 60 * 1000,
  );

  challengeRows.push(
    {
      id: seedUuid(`challenge:${SUSPENDED_PENDING_USER.id}:account_appeal`),
      userId: SUSPENDED_PENDING_USER.id,
      purpose: "account_appeal",
      targetEmail: SUSPENDED_PENDING_USER.email,
      secretHash: seedSha256(
        `seed-challenge-secret:${SUSPENDED_PENDING_USER.id}:account_appeal`,
      ),
      attempts: 1,
      maxAttempts: 5,
      expiresAt: new Date(appealChallengeCreatedAt.getTime() + 15 * 60 * 1000),
      consumedAt: new Date(appealChallengeCreatedAt.getTime() + 4 * 60 * 1000),
      revokedAt: null,
      createdAt: appealChallengeCreatedAt,
    },
    {
      id: seedUuid(`challenge:${DELETED_USER.id}:account_deletion`),
      userId: DELETED_USER.id,
      purpose: "account_deletion",
      targetEmail: DELETED_USER.email,
      secretHash: seedSha256(
        `seed-challenge-secret:${DELETED_USER.id}:account_deletion`,
      ),
      attempts: 1,
      maxAttempts: 5,
      expiresAt: new Date(
        deletionChallengeCreatedAt.getTime() + 15 * 60 * 1000,
      ),
      consumedAt: DELETED_USER.statusUpdatedAt,
      revokedAt: null,
      createdAt: deletionChallengeCreatedAt,
    },
  );

  await tx.insert(authChallenges).values(challengeRows).onConflictDoNothing();

  // 5. Security Events (safe audit history — zero secrets)
  const securityEventRows: NewSecurityEvent[] = DEMO_USERS.flatMap(
    (user, index) => {
      const sessionId = seedUuid(`session:web:${user.id}`);

      return [
        {
          id: seedUuid(`sec-event:login:${user.id}`),
          userId: user.id,
          sessionId,
          eventType: "auth.login",
          outcome: "success",
          reason: null,
          metadata: { method: "password", clientType: "web" },
          occurredAt: new Date(now - (index + 1) * DAY_MS),
        },
        {
          id: seedUuid(`sec-event:refresh:${user.id}`),
          userId: user.id,
          sessionId,
          eventType: "auth.token_refresh",
          outcome: "success",
          reason: null,
          metadata: { rotated: true },
          occurredAt: new Date(now - (index + 2) * HOUR_MS),
        },
      ];
    },
  );

  // Add one failed login attempt and account-suspension security events for realism.
  securityEventRows.push(
    {
      id: seedUuid("sec-event:failed-login:alexmorgan"),
      userId: DEMO_USERS[0].id,
      sessionId: null,
      eventType: "auth.login",
      outcome: "failure",
      reason: "invalid_credentials",
      metadata: { clientType: "web", ip: "198.51.100.99" },
      occurredAt: new Date(now - 5 * DAY_MS),
    },
    {
      id: seedUuid(`sec-event:suspended:${SUSPENDED_PENDING_USER.id}`),
      userId: SUSPENDED_PENDING_USER.id,
      sessionId: null,
      eventType: SECURITY_EVENT_TYPES.ACCOUNT_SUSPENDED,
      outcome: SECURITY_EVENT_OUTCOMES.SUCCESS,
      reason: "account_suspended",
      metadata: { seeded: true },
      occurredAt: SUSPENDED_PENDING_USER.statusUpdatedAt,
    },
    {
      id: seedUuid(`sec-event:suspended:${SUSPENDED_TIMED_USER.id}`),
      userId: SUSPENDED_TIMED_USER.id,
      sessionId: null,
      eventType: SECURITY_EVENT_TYPES.ACCOUNT_SUSPENDED,
      outcome: SECURITY_EVENT_OUTCOMES.SUCCESS,
      reason: "account_suspended",
      metadata: {
        seeded: true,
        suspendedUntil: SUSPENDED_TIMED_USER.suspendedUntil?.toISOString(),
      },
      occurredAt: SUSPENDED_TIMED_USER.statusUpdatedAt,
    },
  );

  await tx
    .insert(securityEvents)
    .values(securityEventRows)
    .onConflictDoNothing();

  // 6. Waitlist Subscribers
  const waitlistEmails = [
    "early.reader1@writespace.test",
    "systems.author@writespace.test",
    "frontend.craft@writespace.test",
    "db.internals@writespace.test",
    "indie.builder@writespace.test",
    "rust.engineer@writespace.test",
    "cloud.architect@writespace.test",
    "open.source.dev@writespace.test",
  ];

  const waitlistRows = waitlistEmails.map((email, index) => ({
    id: seedUuid(`waitlist:${email}`),
    email,
    createdAt: new Date(now - (30 - index * 3) * DAY_MS),
  }));

  await tx
    .insert(waitlistSubscribers)
    .values(waitlistRows)
    .onConflictDoNothing();

  return {
    authIdentities: identityRows.length,
    authSessions: sessionRows.length,
    refreshTokens: refreshTokenCount,
    authChallenges: challengeRows.length,
    securityEvents: securityEventRows.length,
    waitlistSubscribers: waitlistRows.length,
  };
}
