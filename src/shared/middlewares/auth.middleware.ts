import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { AppError } from "../utils/app.error";
import { HTTP_STATUS } from "../constants/http-codes";
import { IJwtPayload } from "@modules/auth/interface/auth.interface";
import { sessionService } from "@modules/sessions/session.service";
import env from "@config/env";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Runtime type guard ensuring the decoded JWT payload contains valid UUIDs
 * for `id` and `sid` and a supported Writespace role.
 */
const isValidJwtPayload = (payload: unknown): payload is IJwtPayload => {
  if (typeof payload !== "object" || payload === null) {
    return false;
  }

  const data = payload as Record<string, unknown>;

  return (
    typeof data.id === "string" &&
    UUID_REGEX.test(data.id) &&
    typeof data.sid === "string" &&
    UUID_REGEX.test(data.sid) &&
    (data.role === "user" || data.role === "admin")
  );
};

/**
 * Verify a raw Bearer access token and confirm its backing server-side
 * session in `auth_sessions` is still active and belongs to the user.
 */
async function verifyAccessToken(token: string): Promise<{
  id: string;
  role: IJwtPayload["role"];
  sessionId: string;
}> {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"],
  });

  if (!isValidJwtPayload(decoded)) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Invalid token payload");
  }

  // Verify that the session associated with this access token
  // is still active and belongs to the authenticated account.
  const sessionIsValid = await sessionService.isSessionValidForAccess(
    decoded.sid,
    decoded.id,
  );

  if (!sessionIsValid) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Session expired or revoked");
  }

  return {
    id: decoded.id,
    role: decoded.role,
    sessionId: decoded.sid,
  };
}

/**
 * Normalize JWT verification failures into consistent `401 Unauthorized`
 * `AppError` instances.
 *
 * `TokenExpiredError` extends `JsonWebTokenError`, so it must be checked first.
 */
function forwardAuthError(error: unknown, next: NextFunction): void {
  if (error instanceof jwt.TokenExpiredError) {
    next(new AppError(HTTP_STATUS.UNAUTHORIZED, "Token expired"));
  } else if (error instanceof jwt.JsonWebTokenError) {
    next(new AppError(HTTP_STATUS.UNAUTHORIZED, "Invalid token"));
  } else {
    next(error);
  }
}

/**
 * Strict authentication middleware for protected routes.
 *
 * Requires a valid `Authorization: Bearer <token>` header backed by an active
 * `auth_sessions` record, populating `req.user` (`{ id, role, sessionId }`).
 */
export const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AppError(
        HTTP_STATUS.UNAUTHORIZED,
        "No token provided, authorization denied",
      );
    }

    const token = authHeader.slice(7).trim();

    if (!token) {
      throw new AppError(
        HTTP_STATUS.UNAUTHORIZED,
        "No token provided, authorization denied",
      );
    }

    req.user = await verifyAccessToken(token);

    next();
  } catch (error) {
    forwardAuthError(error, next);
  }
};

/**
 * Optional authentication middleware for public-readable endpoints
 * (published feeds, single Articles/Posts, public profiles, comments).
 *
 * Behavior:
 * - No `Authorization` header: leaves `req.user = undefined` and continues so
 *   unauthenticated visitors and SSR crawlers can read published content.
 * - `Authorization` header present: validates the Bearer token and backing
 *   session strictly, attaching `req.user` (enabling `myReaction`, `isLikedByMe`,
 *   `isSavedByMe`, `isFollowingByMe`, and owner draft access) or returning `401`
 *   on expired/invalid tokens so first-party clients know to refresh their session.
 */
export const optionalAuthenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || authHeader.trim() === "") {
      req.user = undefined;
      next();
      return;
    }

    if (!authHeader.startsWith("Bearer ")) {
      throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Invalid token");
    }

    const token = authHeader.slice(7).trim();

    if (!token) {
      throw new AppError(
        HTTP_STATUS.UNAUTHORIZED,
        "No token provided, authorization denied",
      );
    }

    req.user = await verifyAccessToken(token);

    next();
  } catch (error) {
    forwardAuthError(error, next);
  }
};

/**
 * RBAC middleware to restrict access to specific roles.
 *
 * Usage:
 * - `authorize("admin")`
 * - `authorize("admin", "user")`
 *
 * Note: `req.user` must be populated by `authenticate()` first.
 */
export const authorize = (...allowedRoles: string[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const userRole = req.user?.role;

    if (!userRole) {
      next(
        new AppError(
          HTTP_STATUS.FORBIDDEN,
          "Access Forbidden: User role not defined",
        ),
      );
      return;
    }

    if (!allowedRoles.includes(userRole)) {
      next(
        new AppError(
          HTTP_STATUS.FORBIDDEN,
          "Access Forbidden: Insufficient permissions",
        ),
      );
      return;
    }

    next();
  };
};
