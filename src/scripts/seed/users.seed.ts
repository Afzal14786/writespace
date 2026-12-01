import bcrypt from "bcryptjs";

import { users } from "@db/schema";

import { BCRYPT_SALT_ROUNDS, DEMO_PASSWORD, DEMO_USERS } from "./seed-data";
import { LIFECYCLE_USERS } from "./seed-lifecycle-data";
import type { SeedTransaction } from "./seed-types";

/**
 * Seeds the 12 active demo accounts first (ensuring the primary admin exists
 * for self-referencing `statusUpdatedBy` foreign keys), followed by the 4
 * lifecycle/moderation accounts (`suspended`, `banned`, and `deleted`).
 *
 * Returns a `userId -> bcryptHash` map reused by `auth.seed.ts` so password
 * identities stay synchronized without hashing twice.
 */
export async function seedUsers(tx: SeedTransaction) {
  console.info("Seeding users...");

  const totalUsers = DEMO_USERS.length + LIFECYCLE_USERS.length;
  const passwordHashes = await Promise.all(
    Array.from({ length: totalUsers }, () =>
      bcrypt.hash(DEMO_PASSWORD, BCRYPT_SALT_ROUNDS),
    ),
  );

  const passwordHashEntries: [string, string][] = [];

  // 1. Insert active demo accounts first so ADMIN_USER_ID is committed in-tx
  // before lifecycle accounts reference it via `status_updated_by`.
  const activeUserRows = DEMO_USERS.map((user, index) => {
    const hash = passwordHashes[index];
    passwordHashEntries.push([user.id, hash]);

    return {
      id: user.id,
      fullname: user.fullname,
      username: user.username,
      email: user.email,
      passwordHash: hash,

      bio: user.bio,
      headline: user.headline,
      location: user.location,

      profileImageUrl: user.profileImageUrl,
      profileImagePublicId: null,

      bannerImageUrl: user.bannerImageUrl,
      bannerImagePublicId: null,

      website: user.website,
      github: user.github,
      linkedin: user.linkedin,
      twitter: user.twitter,
      youtube: user.youtube,
      leetcode: user.leetcode,
      codeforces: user.codeforces,
      instagram: null,
      facebook: null,
      geeksforgeeks: null,

      totalPosts: 0,
      totalReads: 0,
      totalFollowers: 0,
      totalFollowing: 0,

      role: index === 0 ? ("admin" as const) : ("user" as const),
      status: "active" as const,

      statusReason: null,
      statusUpdatedAt: null,
      statusUpdatedBy: null,
      suspendedUntil: null,

      loginAttempts: 0,
      lockUntil: null,

      googleAuth: user.googleAuth,
      githubAuth: user.githubAuth,

      createdAt: user.createdAt,
      updatedAt: user.createdAt,
    };
  });

  await tx.insert(users).values(activeUserRows).onConflictDoNothing({
    target: users.id,
  });

  // 2. Insert non-active lifecycle accounts with full moderation metadata.
  const lifecycleUserRows = LIFECYCLE_USERS.map((user, idx) => {
    const hash = passwordHashes[DEMO_USERS.length + idx];
    passwordHashEntries.push([user.id, hash]);

    return {
      id: user.id,
      fullname: user.fullname,
      username: user.username,
      email: user.email,
      passwordHash: hash,

      bio: user.bio,
      headline: user.headline,
      location: user.location,

      profileImageUrl: user.profileImageUrl,
      profileImagePublicId: null,

      bannerImageUrl: user.bannerImageUrl,
      bannerImagePublicId: null,

      website: user.website,
      github: user.github,
      linkedin: user.linkedin,
      twitter: user.twitter,
      youtube: user.youtube,
      leetcode: user.leetcode,
      codeforces: user.codeforces,
      instagram: null,
      facebook: null,
      geeksforgeeks: null,

      totalPosts: 0,
      totalReads: 0,
      totalFollowers: 0,
      totalFollowing: 0,

      role: "user" as const,
      status: user.status,

      statusReason: user.statusReason,
      statusUpdatedAt: user.statusUpdatedAt,
      statusUpdatedBy: user.statusUpdatedBy,
      suspendedUntil: user.suspendedUntil,

      loginAttempts: 0,
      lockUntil: null,

      googleAuth: user.googleAuth,
      githubAuth: user.githubAuth,

      createdAt: user.createdAt,
      updatedAt: user.statusUpdatedAt,
    };
  });

  await tx.insert(users).values(lifecycleUserRows).onConflictDoNothing({
    target: users.id,
  });

  console.info(
    `Users seeded: ${activeUserRows.length} active, ${lifecycleUserRows.length} lifecycle`,
  );

  return new Map(passwordHashEntries);
}
