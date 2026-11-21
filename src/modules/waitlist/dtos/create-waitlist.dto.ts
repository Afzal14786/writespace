import { z } from "zod";

export const createWaitlistSchema = z.object({
  body: z.object({
    email: z
      .string()
      .trim()
      .min(1, "Email is required")
      .max(254, "Email address is too long")
      .email("Please provide a valid email address")
      .transform((email) => email.toLowerCase()),
  }),
});

export type CreateWaitlistInput = z.infer<typeof createWaitlistSchema>["body"];
