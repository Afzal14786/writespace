export const SUSPENDED_AUTHOR_FULLNAME = "Suspended User";
export const DELETED_AUTHOR_FULLNAME = "Deleted User";

export interface PublicAuthorBase {
  id: string;
  username: string;
  fullname: string;
  profileImageUrl: string | null;
}

export interface MaskedPublicAuthor extends PublicAuthorBase {
  isSuspended: boolean;
}

export function isActiveAccountStatus(
  status: string | null | undefined,
): boolean {
  return status === "active";
}

export function maskPublicAuthor(
  author: PublicAuthorBase,
  status: string | null | undefined,
): MaskedPublicAuthor {
  if (isActiveAccountStatus(status)) {
    return {
      ...author,
      isSuspended: false,
    };
  }

  return {
    id: author.id,
    username: "",
    fullname:
      status === "deleted"
        ? DELETED_AUTHOR_FULLNAME
        : SUSPENDED_AUTHOR_FULLNAME,
    profileImageUrl: null,
    isSuspended: true,
  };
}

export function maskPublicAuthorWithFollow(
  author: PublicAuthorBase,
  status: string | null | undefined,
  isFollowingByMe: boolean,
): MaskedPublicAuthor & { isFollowingByMe: boolean } {
  const masked = maskPublicAuthor(author, status);

  return {
    ...masked,
    isFollowingByMe: masked.isSuspended ? false : isFollowingByMe,
  };
}
