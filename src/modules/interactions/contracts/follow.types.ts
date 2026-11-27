export interface FollowUserInput {
  actorId: string;
  targetUserId: string;
}

export interface UnfollowUserInput {
  actorId: string;
  targetUserId: string;
}

export interface FollowResult {
  followerId: string;
  followingId: string;
  isFollowing: boolean;
}

export interface FollowCursor {
  createdAt: string;
  id: string;
}

export interface FollowUserListItem {
  id: string;
  username: string;
  fullname: string;
  headline: string | null;
  profileImageUrl: string | null;
  followedAt: Date;
  isFollowingByMe: boolean;
}

export interface FollowListPageResult {
  users: FollowUserListItem[];
  nextCursor: string | null;
}
