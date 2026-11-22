import bcrypt from "bcryptjs";

import { users } from "@db/schema";

import { BCRYPT_SALT_ROUNDS, DEMO_PASSWORD, DEMO_USERS } from "./seed-data";

import type { SeedTransaction } from "./seed-types";

export async function seedUsers(tx: SeedTransaction) {
  console.info("Seeding users...");

  const passwordHashes = await Promise.all(
    DEMO_USERS.map(() => bcrypt.hash(DEMO_PASSWORD, BCRYPT_SALT_ROUNDS)),
  );

  const passwordHashEntries: [string, string][] = [];

  const userRows = DEMO_USERS.map((user, index) => {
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

      loginAttempts: 0,
      lockUntil: null,

      googleAuth: user.googleAuth,
      githubAuth: user.githubAuth,

      createdAt: user.createdAt,
      updatedAt: user.createdAt,
    };
  });

  await tx.insert(users).values(userRows).onConflictDoNothing({
    target: users.id,
  });

  console.info(`Users seeded: ${userRows.length}`);

  return new Map(passwordHashEntries);
}
