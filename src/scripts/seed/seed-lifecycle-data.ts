import type { ContentDocument } from "@db/schema/content-document";
import type { ContentModerationStatus } from "@db/schema/content-items";
import type { User } from "@db/schema/users";
import { calculateArticleReadTime } from "@modules/articles/domain/article-content";

import { DEMO_USERS, seedUuid, type DemoUser } from "./seed-data";

/**
 * Shared reference timestamp captured once per seed execution so user status
 * updates, revoked sessions, moderation timestamps, appeals, and audit logs
 * stay chronologically consistent across all seed modules.
 */
export const SEED_NOW_MS = Date.now();
export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** Primary seeded administrator account (`alexmorgan`). */
export const ADMIN_USER = DEMO_USERS[0];
export const ADMIN_USER_ID = ADMIN_USER.id;

/** Active user with a historical approved appeal (`liamgarcia`). */
export const REINSTATED_USER = DEMO_USERS[8];

export type NonActiveUserStatus = Exclude<User["status"], "active">;

export interface LifecycleDemoUser extends DemoUser {
  status: NonActiveUserStatus;
  statusReason: string;
  statusUpdatedAt: Date;
  /** References either the acting admin or the user themselves (self-deletion). */
  statusUpdatedBy: string;
  /** Non-null only for time-bounded suspensions. */
  suspendedUntil: Date | null;
  /** Reason recorded when revoking the account's historical sessions. */
  sessionRevokeReason: string;
}

const suspendedPendingId = seedUuid("user:marcusreed");
const suspendedTimedId = seedUuid("user:derekvance");
const bannedUserId = seedUuid("user:victorcross");
const deletedUserId = seedUuid("user:elenawalker");

/**
 * Dedicated non-active accounts for exercising Admin User Management,
 * Account Appeals, login/OAuth restriction gates, and public author masking
 * (`Suspended User` vs `Deleted User`) without altering the 12 active demo users.
 */
export const LIFECYCLE_USERS: readonly LifecycleDemoUser[] = [
  {
    id: suspendedPendingId,
    fullname: "Marcus Reed",
    username: "marcusreed",
    email: "marcusreed@writespace.test",
    bio: "Growth marketer sharing automation workflows and link-building experiments.",
    headline: "Automation Specialist",
    location: "Austin, USA",
    profileImageUrl:
      "https://api.dicebear.com/9.x/avataaars/svg?seed=marcusreed",
    bannerImageUrl:
      "https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=1400",
    timezone: "America/Chicago",
    googleAuth: false,
    githubAuth: false,
    website: "https://example.com/profiles/marcusreed",
    github: "https://github.com/marcusreed",
    linkedin: null,
    twitter: null,
    youtube: null,
    leetcode: null,
    codeforces: null,
    createdAt: new Date(Date.UTC(2026, 1, 2)),
    status: "suspended",
    statusReason:
      "Repeated promotional spam links posted across technical discussion threads.",
    statusUpdatedAt: new Date(SEED_NOW_MS - 3 * DAY_MS),
    statusUpdatedBy: ADMIN_USER_ID,
    suspendedUntil: null,
    sessionRevokeReason: "account_suspended",
  },
  {
    id: suspendedTimedId,
    fullname: "Derek Vance",
    username: "derekvance",
    email: "derekvance@writespace.test",
    bio: "Systems tinkerer benchmarking Linux kernels and storage engines.",
    headline: "Systems Consultant",
    location: "Berlin, Germany",
    profileImageUrl:
      "https://api.dicebear.com/9.x/avataaars/svg?seed=derekvance",
    bannerImageUrl:
      "https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=1400",
    timezone: "Europe/Berlin",
    googleAuth: true,
    githubAuth: false,
    website: "https://example.com/profiles/derekvance",
    github: "https://github.com/derekvance",
    linkedin: null,
    twitter: null,
    youtube: null,
    leetcode: null,
    codeforces: null,
    createdAt: new Date(Date.UTC(2026, 1, 5)),
    status: "suspended",
    statusReason:
      "Temporary 14-day suspension for hostile replies violating community guidelines.",
    statusUpdatedAt: new Date(SEED_NOW_MS - 4 * DAY_MS),
    statusUpdatedBy: ADMIN_USER_ID,
    suspendedUntil: new Date(SEED_NOW_MS + 10 * DAY_MS),
    sessionRevokeReason: "account_suspended",
  },
  {
    id: bannedUserId,
    fullname: "Victor Cross",
    username: "victorcross",
    email: "victorcross@writespace.test",
    bio: "Publishing unverified crypto arbitrage bots and scraping guides.",
    headline: "Independent Trader",
    location: "Unknown",
    profileImageUrl:
      "https://api.dicebear.com/9.x/avataaars/svg?seed=victorcross",
    bannerImageUrl:
      "https://images.unsplash.com/photo-1497366216548-37526070297c?w=1400",
    timezone: "UTC",
    googleAuth: false,
    githubAuth: false,
    website: "https://example.com/profiles/victorcross",
    github: null,
    linkedin: null,
    twitter: null,
    youtube: null,
    leetcode: null,
    codeforces: null,
    createdAt: new Date(Date.UTC(2026, 1, 8)),
    status: "banned",
    statusReason:
      "Permanent ban for distributing credential-harvesting links and evading prior suspensions.",
    statusUpdatedAt: new Date(SEED_NOW_MS - 7 * DAY_MS),
    statusUpdatedBy: ADMIN_USER_ID,
    suspendedUntil: null,
    sessionRevokeReason: "account_banned",
  },
  {
    id: deletedUserId,
    fullname: "Elena Walker",
    username: "elenawalker",
    email: "elenawalker@writespace.test",
    bio: "Former frontend contributor who voluntarily closed their account.",
    headline: "UI Engineer",
    location: "Seattle, USA",
    profileImageUrl:
      "https://api.dicebear.com/9.x/avataaars/svg?seed=elenawalker",
    bannerImageUrl:
      "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=1400",
    timezone: "America/Los_Angeles",
    googleAuth: true,
    githubAuth: true,
    website: "https://example.com/profiles/elenawalker",
    github: "https://github.com/elenawalker",
    linkedin: null,
    twitter: null,
    youtube: null,
    leetcode: null,
    codeforces: null,
    createdAt: new Date(Date.UTC(2026, 1, 10)),
    status: "deleted",
    statusReason: "User requested account deletion",
    statusUpdatedAt: new Date(SEED_NOW_MS - 2 * DAY_MS),
    statusUpdatedBy: deletedUserId,
    suspendedUntil: null,
    sessionRevokeReason: "account_deleted",
  },
] as const;

export const SUSPENDED_PENDING_USER = LIFECYCLE_USERS[0];
export const SUSPENDED_TIMED_USER = LIFECYCLE_USERS[1];
export const BANNED_USER = LIFECYCLE_USERS[2];
export const DELETED_USER = LIFECYCLE_USERS[3];

/** Combined roster of active and lifecycle users for auth identity seeding. */
export const ALL_SEED_USERS: readonly DemoUser[] = [
  ...DEMO_USERS,
  ...LIFECYCLE_USERS,
];

interface LifecycleContentBase {
  id: string;
  authorId: string;
  status: "published";
  publishDate: Date;
  createdAt: Date;
  updatedAt: Date;
  viewCount: number;
  moderationStatus: ContentModerationStatus;
  moderationReason: string | null;
  moderatedAt: Date | null;
  moderatedBy: string | null;
  contentDocument: ContentDocument;
  tags: string[];
}

export interface LifecyclePostFixture extends LifecycleContentBase {
  contentType: "post";
}

export interface LifecycleArticleFixture extends LifecycleContentBase {
  contentType: "article";
  title: string;
  slug: string;
  subtitle: string;
  excerpt: string;
  readTime: number;
  coverImageUrl: string;
  coverImageAltText: string;
  coverImageCredit: string;
}

export type LifecycleContentFixture =
  | LifecyclePostFixture
  | LifecycleArticleFixture;

const removedArticleDocument: ContentDocument = {
  version: 1,
  blocks: [
    {
      type: "paragraph",
      children: [
        {
          type: "text",
          text: "This article was removed by platform moderation after multiple user reports flagged deceptive external links.",
        },
      ],
    },
    {
      type: "callout",
      tone: "warning",
      children: [
        {
          type: "text",
          text: "Seed fixture reserved for testing the Admin Content Moderation removal and restoration flow.",
        },
      ],
    },
  ],
};

/**
 * Deterministic content fixtures owned by non-active accounts:
 * - Two `visible` published posts allow verifying dynamic `Suspended User` and
 *   `Deleted User` author masking in public feeds without data loss.
 * - Two `removed` items (one post, one article) populate the Admin Content
 *   Moderation queue so restore/audit workflows can be tested immediately.
 */
export const LIFECYCLE_CONTENT_FIXTURES: readonly LifecycleContentFixture[] = [
  {
    id: seedUuid("content:lifecycle:suspended-visible-post"),
    contentType: "post",
    authorId: SUSPENDED_PENDING_USER.id,
    status: "published",
    createdAt: new Date(SEED_NOW_MS - 12 * DAY_MS),
    publishDate: new Date(SEED_NOW_MS - 12 * DAY_MS + HOUR_MS),
    updatedAt: new Date(SEED_NOW_MS - 12 * DAY_MS + HOUR_MS),
    viewCount: 84,
    moderationStatus: "visible",
    moderationReason: null,
    moderatedAt: null,
    moderatedBy: null,
    tags: ["automation", "backend"],
    contentDocument: {
      version: 1,
      blocks: [
        {
          type: "paragraph",
          children: [
            {
              type: "text",
              text: "Historical engineering note authored before this account was suspended. Public feeds should render the author dynamically as Suspended User.",
            },
          ],
        },
      ],
    },
  },
  {
    id: seedUuid("content:lifecycle:deleted-visible-post"),
    contentType: "post",
    authorId: DELETED_USER.id,
    status: "published",
    createdAt: new Date(SEED_NOW_MS - 10 * DAY_MS),
    publishDate: new Date(SEED_NOW_MS - 10 * DAY_MS + HOUR_MS),
    updatedAt: new Date(SEED_NOW_MS - 10 * DAY_MS + HOUR_MS),
    viewCount: 142,
    moderationStatus: "visible",
    moderationReason: null,
    moderatedAt: null,
    moderatedBy: null,
    tags: ["css", "frontend", "accessibility"],
    contentDocument: {
      version: 1,
      blocks: [
        {
          type: "paragraph",
          children: [
            {
              type: "text",
              text: "Design tokens make dark-mode contrast audits predictable. This post remains preserved after voluntary account closure and should mask its author as Deleted User.",
            },
          ],
        },
      ],
    },
  },
  {
    id: seedUuid("content:lifecycle:moderated-removed-post"),
    contentType: "post",
    authorId: SUSPENDED_PENDING_USER.id,
    status: "published",
    createdAt: new Date(SEED_NOW_MS - 5 * DAY_MS),
    publishDate: new Date(SEED_NOW_MS - 5 * DAY_MS + HOUR_MS),
    updatedAt: new Date(SEED_NOW_MS - 3 * DAY_MS),
    viewCount: 29,
    moderationStatus: "removed",
    moderationReason:
      "Removed during report triage: repetitive affiliate spam violating community guidelines.",
    moderatedAt: new Date(SEED_NOW_MS - 3 * DAY_MS),
    moderatedBy: ADMIN_USER_ID,
    tags: ["spam-sample"],
    contentDocument: {
      version: 1,
      blocks: [
        {
          type: "paragraph",
          children: [
            {
              type: "text",
              text: "Promotional spam fixture hidden from public feeds via moderation_status = 'removed' for admin moderation testing.",
            },
          ],
        },
      ],
    },
  },
  {
    id: seedUuid("content:lifecycle:moderated-removed-article"),
    contentType: "article",
    authorId: BANNED_USER.id,
    status: "published",
    createdAt: new Date(SEED_NOW_MS - 9 * DAY_MS),
    publishDate: new Date(SEED_NOW_MS - 9 * DAY_MS + HOUR_MS),
    updatedAt: new Date(SEED_NOW_MS - 7 * DAY_MS),
    viewCount: 51,
    moderationStatus: "removed",
    moderationReason:
      "Removed alongside permanent account ban for distributing deceptive links.",
    moderatedAt: new Date(SEED_NOW_MS - 7 * DAY_MS),
    moderatedBy: ADMIN_USER_ID,
    title: "Automated Scraping Playbook (Moderated Sample)",
    slug: "automated-scraping-playbook-moderated-sample",
    subtitle: "Moderated article fixture hidden from public discovery",
    excerpt:
      "Moderated article fixture used to verify admin content review and restoration.",
    readTime: calculateArticleReadTime(removedArticleDocument),
    coverImageUrl:
      "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1400",
    coverImageAltText: "Moderated sample article cover",
    coverImageCredit: "Unsplash",
    tags: ["moderation-sample"],
    contentDocument: removedArticleDocument,
  },
] as const;

export const REMOVED_POST_FIXTURE = LIFECYCLE_CONTENT_FIXTURES[2];
export const REMOVED_ARTICLE_FIXTURE = LIFECYCLE_CONTENT_FIXTURES[3];

/** Deterministic IDs shared between `interactions.seed.ts` and `admin.seed.ts`. */
export const SEED_MODERATION_IDS = {
  removedPostReportId: seedUuid("report:content:removed-post"),
  removedArticleReportId: seedUuid("report:content:removed-article"),
  autoHiddenCommentReportId: seedUuid("report:comment:1"),
  removedCommentReportId: seedUuid("report:comment:2"),
  dismissedCommentReportId: seedUuid("report:comment:3"),
  openContentReportId: seedUuid("report:content:1"),
  openCommentReportId: seedUuid("report:comment:open-1"),
  pendingAppealId: seedUuid("appeal:pending:marcusreed"),
  rejectedAppealId: seedUuid("appeal:rejected:derekvance"),
  approvedAppealId: seedUuid("appeal:approved:liamgarcia"),
} as const;
