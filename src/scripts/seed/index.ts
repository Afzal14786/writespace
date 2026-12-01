import { count } from "drizzle-orm";

import env from "@config/env";
import { db, pool } from "../../db";
import {
  accountAppeals,
  adminAuditLogs,
  articleMedia,
  articles,
  authChallenges,
  authIdentities,
  authSessions,
  commentReactions,
  comments,
  contentItems,
  contentMentions,
  contentReactions,
  contentReports,
  contentSaves,
  contentShares,
  follows,
  interactionEvents,
  notificationDeliveries,
  notificationDeliveryAttempts,
  notificationGroupEvents,
  notificationGroups,
  notificationPreferences,
  notificationSuppressions,
  notificationUserSettings,
  notifications,
  outboxEvents,
  postMedia,
  posts,
  processedEvents,
  refreshTokens,
  securityEvents,
  users,
  waitlistSubscribers,
} from "@db/schema";

import { seedAdminData } from "./admin.seed";
import { seedAuthAndWaitlist } from "./auth.seed";
import { seedContent } from "./content.seed";
import { seedCounters } from "./counters.seed";
import { seedInteractionData } from "./interactions.seed";
import { seedNotifications } from "./notifications.seed";
import { DEMO_PASSWORD } from "./seed-data";
import { seedSocialData } from "./social.seed";
import { seedUsers } from "./users.seed";

/**
 * Only loopback addresses and Docker Compose's local `postgres` service host
 * may ever be targeted by the local development seed runner.
 */
const ALLOWED_LOCAL_SEED_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "postgres",
]);

/**
 * Fail-closed guard preventing accidental execution of demo seed data against
 * production or any remote cloud PostgreSQL instance (e.g., Aiven).
 */
function assertSafeLocalSeedEnvironment(): void {
  if (env.NODE_ENV === "production" || process.env.NODE_ENV === "production") {
    throw new Error(
      "Refusing to run database seed while NODE_ENV=production. Seed data is strictly for local development.",
    );
  }

  const parsedDbUrl = new URL(env.DATABASE_URL);
  const hostname = parsedDbUrl.hostname.toLowerCase();

  if (!ALLOWED_LOCAL_SEED_HOSTS.has(hostname)) {
    throw new Error(
      `Refusing to run database seed against non-local database host "${hostname}". ` +
        "Allowed local hosts: localhost, 127.0.0.1, ::1, postgres.",
    );
  }
}

async function main() {
  try {
    assertSafeLocalSeedEnvironment();

    const summary = await db.transaction(async (tx) => {
      const [existingUser] = await tx
        .select({ id: users.id })
        .from(users)
        .limit(1);

      if (existingUser) {
        throw new Error(
          "The users table is not empty. Seeding is intended for a clean local database. No seed records were inserted.",
        );
      }

      console.log("[seed] Creating active and lifecycle demo users...");
      const passwordHashByUserId = await seedUsers(tx);

      console.log("[seed] Creating auth records and waitlist subscribers...");
      const auth = await seedAuthAndWaitlist(tx, passwordHashByUserId);

      console.log("[seed] Creating Posts, Articles, and media...");
      await seedContent(tx);

      console.log("[seed] Creating follows and mentions...");
      const social = await seedSocialData(tx);

      console.log("[seed] Creating comments, interactions, and reports...");
      const interactions = await seedInteractionData(tx);

      console.log("[seed] Creating account appeals and admin audit logs...");
      const admin = await seedAdminData(tx);

      console.log(
        "[seed] Creating notifications, preferences, deliveries, and outbox history...",
      );
      const notificationSummary = await seedNotifications(tx);

      console.log("[seed] Synchronizing denormalized counters...");
      const counters = await seedCounters(tx);

      const [
        usersCount,
        followsCount,
        authIdentitiesCount,
        authSessionsCount,
        refreshTokensCount,
        authChallengesCount,
        securityEventsCount,
        contentItemsCount,
        postsCount,
        articlesCount,
        postMediaCount,
        articleMediaCount,
        contentMentionsCount,
        commentsCount,
        contentReactionsCount,
        commentReactionsCount,
        contentSavesCount,
        contentSharesCount,
        contentReportsCount,
        accountAppealsCount,
        adminAuditLogsCount,
        notificationsCount,
        notificationGroupsCount,
        notificationGroupEventsCount,
        notificationPreferencesCount,
        notificationUserSettingsCount,
        notificationDeliveriesCount,
        notificationDeliveryAttemptsCount,
        notificationSuppressionsCount,
        interactionEventsCount,
        outboxEventsCount,
        processedEventsCount,
        waitlistCount,
      ] = await Promise.all([
        tx.select({ total: count() }).from(users),
        tx.select({ total: count() }).from(follows),
        tx.select({ total: count() }).from(authIdentities),
        tx.select({ total: count() }).from(authSessions),
        tx.select({ total: count() }).from(refreshTokens),
        tx.select({ total: count() }).from(authChallenges),
        tx.select({ total: count() }).from(securityEvents),
        tx.select({ total: count() }).from(contentItems),
        tx.select({ total: count() }).from(posts),
        tx.select({ total: count() }).from(articles),
        tx.select({ total: count() }).from(postMedia),
        tx.select({ total: count() }).from(articleMedia),
        tx.select({ total: count() }).from(contentMentions),
        tx.select({ total: count() }).from(comments),
        tx.select({ total: count() }).from(contentReactions),
        tx.select({ total: count() }).from(commentReactions),
        tx.select({ total: count() }).from(contentSaves),
        tx.select({ total: count() }).from(contentShares),
        tx.select({ total: count() }).from(contentReports),
        tx.select({ total: count() }).from(accountAppeals),
        tx.select({ total: count() }).from(adminAuditLogs),
        tx.select({ total: count() }).from(notifications),
        tx.select({ total: count() }).from(notificationGroups),
        tx.select({ total: count() }).from(notificationGroupEvents),
        tx.select({ total: count() }).from(notificationPreferences),
        tx.select({ total: count() }).from(notificationUserSettings),
        tx.select({ total: count() }).from(notificationDeliveries),
        tx.select({ total: count() }).from(notificationDeliveryAttempts),
        tx.select({ total: count() }).from(notificationSuppressions),
        tx.select({ total: count() }).from(interactionEvents),
        tx.select({ total: count() }).from(outboxEvents),
        tx.select({ total: count() }).from(processedEvents),
        tx.select({ total: count() }).from(waitlistSubscribers),
      ]);

      return {
        tables: {
          users: Number(usersCount[0].total),
          follows: Number(followsCount[0].total),
          authIdentities: Number(authIdentitiesCount[0].total),
          authSessions: Number(authSessionsCount[0].total),
          refreshTokens: Number(refreshTokensCount[0].total),
          authChallenges: Number(authChallengesCount[0].total),
          securityEvents: Number(securityEventsCount[0].total),
          contentItems: Number(contentItemsCount[0].total),
          posts: Number(postsCount[0].total),
          articles: Number(articlesCount[0].total),
          postMedia: Number(postMediaCount[0].total),
          articleMedia: Number(articleMediaCount[0].total),
          contentMentions: Number(contentMentionsCount[0].total),
          comments: Number(commentsCount[0].total),
          contentReactions: Number(contentReactionsCount[0].total),
          commentReactions: Number(commentReactionsCount[0].total),
          contentSaves: Number(contentSavesCount[0].total),
          contentShares: Number(contentSharesCount[0].total),
          contentReports: Number(contentReportsCount[0].total),
          accountAppeals: Number(accountAppealsCount[0].total),
          adminAuditLogs: Number(adminAuditLogsCount[0].total),
          notifications: Number(notificationsCount[0].total),
          notificationGroups: Number(notificationGroupsCount[0].total),
          notificationGroupEvents: Number(
            notificationGroupEventsCount[0].total,
          ),
          notificationPreferences: Number(
            notificationPreferencesCount[0].total,
          ),
          notificationUserSettings: Number(
            notificationUserSettingsCount[0].total,
          ),
          notificationDeliveries: Number(notificationDeliveriesCount[0].total),
          notificationDeliveryAttempts: Number(
            notificationDeliveryAttemptsCount[0].total,
          ),
          notificationSuppressions: Number(
            notificationSuppressionsCount[0].total,
          ),
          interactionEvents: Number(interactionEventsCount[0].total),
          outboxEvents: Number(outboxEventsCount[0].total),
          processedEvents: Number(processedEventsCount[0].total),
          waitlistSubscribers: Number(waitlistCount[0].total),
        },
        stages: {
          auth,
          social,
          interactions,
          admin,
          notifications: notificationSummary,
          counters,
        },
      };
    });

    console.log(
      "\n[seed] Database seeding completed successfully (33 tables).",
    );
    console.log(JSON.stringify(summary, null, 2));
    console.log(
      `\n[seed] Local demo credentials (shared password: ${DEMO_PASSWORD}):\n` +
        "  - Admin (active):      alexmorgan@writespace.test\n" +
        "  - User (active):       mayachen@writespace.test\n" +
        "  - Suspended (appeal):  marcusreed@writespace.test\n" +
        "  - Suspended (timed):   derekvance@writespace.test\n" +
        "  - Banned:              victorcross@writespace.test\n" +
        "  - Self-deleted:        elenawalker@writespace.test",
    );
  } catch (error) {
    console.error(
      "\n[seed] Database seeding failed. The transaction was rolled back.",
    );

    if (error instanceof Error) {
      console.error(error.message);
    } else {
      console.error(error);
    }

    process.exitCode = 1;
  } finally {
    await pool.end().catch((error) => {
      console.error("[seed] Failed to close the database pool:", error);
    });
  }
}

void main();
