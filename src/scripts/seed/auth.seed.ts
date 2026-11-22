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

import { DEMO_USERS, seedSha256, seedUuid } from "./seed-data";
import type { SeedTransaction } from "./seed-types";

export async function seedAuthAndWaitlist(
  tx: SeedTransaction,
  passwordHashByUserId: Map<string, string>,
) {
  const now = Date.now();
  const hourMs = 60 * 60 * 1000;
  const dayMs = 24 * hourMs;

  // 1. Auth Identities (password for all + OAuth identities where enabled)
  const identityRows: NewAuthIdentity[] = [];

  for (const user of DEMO_USERS) {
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
      lastUsedAt: new Date(now - 2 * hourMs),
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
        lastUsedAt: new Date(now - 12 * hourMs),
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
        lastUsedAt: new Date(now - 24 * hourMs),
        createdAt: user.createdAt,
        updatedAt: user.createdAt,
      });
    }
  }

  await tx.insert(authIdentities).values(identityRows).onConflictDoNothing();

  // 2. Auth Sessions (1 active web session per user + extra active/revoked sessions for alexmorgan & mayachen)
  const sessionRows: NewAuthSession[] = [];
  const activeSessionIds: Array<{
    sessionId: string;
    userId: string;
    createdAt: Date;
  }> = [];

  for (const [index, user] of DEMO_USERS.entries()) {
    const webSessionId = seedUuid(`session:web:${user.id}`);
    const createdAt = new Date(now - (index + 1) * dayMs);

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
      lastSeenAt: new Date(now - (index + 1) * hourMs),
      lastRefreshAt: new Date(now - (index + 2) * hourMs),
      idleExpiresAt: new Date(now + 7 * dayMs),
      absoluteExpiresAt: new Date(now + 30 * dayMs),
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
      const nativeCreatedAt = new Date(now - 3 * dayMs);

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
        lastSeenAt: new Date(now - 5 * hourMs),
        lastRefreshAt: new Date(now - 6 * hourMs),
        idleExpiresAt: new Date(now + 10 * dayMs),
        absoluteExpiresAt: new Date(now + 30 * dayMs),
        revokedAt: null,
        revokeReason: null,
      });

      activeSessionIds.push({
        sessionId: nativeSessionId,
        userId: user.id,
        createdAt: nativeCreatedAt,
      });

      // Historical revoked session
      const revokedCreatedAt = new Date(now - 20 * dayMs);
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
        lastSeenAt: new Date(now - 18 * dayMs),
        lastRefreshAt: new Date(now - 18 * dayMs),
        idleExpiresAt: new Date(now - 10 * dayMs),
        absoluteExpiresAt: new Date(now - 5 * dayMs),
        revokedAt: new Date(now - 18 * dayMs),
        revokeReason: "user_logout",
      });
    }
  }

  await tx.insert(authSessions).values(sessionRows).onConflictDoNothing();

  // 3. Refresh Tokens (1 consumed parent -> 1 active rotated successor per active session)
  let refreshTokenCount = 0;

  for (const session of activeSessionIds) {
    const parentId = seedUuid(`refresh:parent:${session.sessionId}`);
    const currentId = seedUuid(`refresh:current:${session.sessionId}`);

    const parentIssuedAt = session.createdAt;
    const currentIssuedAt = new Date(now - 2 * hourMs);

    await tx.insert(refreshTokens).values({
      id: parentId,
      sessionId: session.sessionId,
      tokenHash: seedSha256(`seed-refresh-parent:${session.sessionId}`),
      parentTokenId: null,
      replacedByTokenId: null,
      issuedAt: parentIssuedAt,
      expiresAt: new Date(parentIssuedAt.getTime() + 14 * dayMs),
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
      expiresAt: new Date(currentIssuedAt.getTime() + 14 * dayMs),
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

  // 4. Auth Challenges (historical consumed/revoked challenges across all 4 purposes)
  const challengePurposes = [
    "registration",
    "email_verification",
    "password_reset",
    "email_change",
  ] as const;

  const challengeRows: NewAuthChallenge[] = DEMO_USERS.slice(0, 8).map(
    (user, index) => {
      const purpose = challengePurposes[index % challengePurposes.length];
      const createdAt = new Date(now - (15 - index) * dayMs);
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
          occurredAt: new Date(now - (index + 1) * dayMs),
        },
        {
          id: seedUuid(`sec-event:refresh:${user.id}`),
          userId: user.id,
          sessionId,
          eventType: "auth.token_refresh",
          outcome: "success",
          reason: null,
          metadata: { rotated: true },
          occurredAt: new Date(now - (index + 2) * hourMs),
        },
      ];
    },
  );

  // Add one failed login attempt audit record for realism
  securityEventRows.push({
    id: seedUuid("sec-event:failed-login:alexmorgan"),
    userId: DEMO_USERS[0].id,
    sessionId: null,
    eventType: "auth.login",
    outcome: "failure",
    reason: "invalid_credentials",
    metadata: { clientType: "web", ip: "198.51.100.99" },
    occurredAt: new Date(now - 5 * dayMs),
  });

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
    createdAt: new Date(now - (30 - index * 3) * dayMs),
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
