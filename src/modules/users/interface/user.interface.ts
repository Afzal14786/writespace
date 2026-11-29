import type { User } from "@db/schema";

export type { User };

// Data returned to the authenticated account owner.
export type PublicUser = Omit<
  User,
  | "passwordHash"
  | "loginAttempts"
  | "lockUntil"
  | "googleAuth"
  | "githubAuth"
  | "statusReason"
  | "statusUpdatedAt"
  | "statusUpdatedBy"
  | "suspendedUntil"
> & {
  hasPassword: boolean;
};

// Data returned when viewing another user's profile.
// Authentication does not grant access to internal account information.
export type PublicProfile = Pick<
  User,
  | "id"
  | "fullname"
  | "username"
  | "bio"
  | "headline"
  | "location"
  | "profileImageUrl"
  | "bannerImageUrl"
  | "youtube"
  | "instagram"
  | "facebook"
  | "twitter"
  | "github"
  | "website"
  | "linkedin"
  | "leetcode"
  | "geeksforgeeks"
  | "codeforces"
  | "totalPosts"
  | "totalReads"
  | "totalFollowers"
  | "totalFollowing"
  | "createdAt"
>;

/**
 * Exact item counts for a single Studio status bucket (`draft`, `scheduled`,
 * or `published`), broken down by content type so both status tabs and
 * `All | Articles | Posts` filter pills stay accurate across pagination.
 */
export interface StudioStatusTypeCounts {
  all: number;
  article: number;
  post: number;
}

/**
 * Aggregated Creator Studio counts for the authenticated author.
 */
export interface StudioContentCounts {
  byStatus: {
    draft: StudioStatusTypeCounts;
    scheduled: StudioStatusTypeCounts;
    published: StudioStatusTypeCounts;
  };
  total: number;
}
