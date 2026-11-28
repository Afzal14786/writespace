import { z } from "zod";

/**
 * Request validation for `POST /api/v1/users/me/delete`.
 *
 * Requires the user to re-type their username plus verify identity with
 * either their current password (password accounts) or a 6-digit email OTP
 * (OAuth-only accounts or password accounts choosing email verification).
 */
export const deleteOwnAccountSchema = z.object({
  body: z
    .object({
      confirmUsername: z
        .string()
        .trim()
        .min(1, "Please type your username to confirm account deletion"),
      password: z
        .string()
        .trim()
        .transform((value) => (value.length > 0 ? value : undefined))
        .optional(),
      otp: z
        .string()
        .trim()
        .regex(/^\d{6}$/, "Verification code must be a 6-digit number")
        .optional(),
      reason: z
        .string()
        .trim()
        .max(500, "Reason cannot exceed 500 characters")
        .transform((value) => (value.length > 0 ? value : undefined))
        .optional(),
    })
    .refine((data) => Boolean(data.password || data.otp), {
      message:
        "Provide your current password or a 6-digit email verification code",
      path: ["password"],
    }),
});

export type DeleteOwnAccountInput = z.infer<
  typeof deleteOwnAccountSchema
>["body"];
