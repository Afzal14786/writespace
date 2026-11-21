import { desc } from "drizzle-orm";

import { db } from "../../../db";
import { waitlistSubscribers } from "@db/schema/waitlist";

class WaitlistRepository {
  /**
   * Creates a waitlist entry.
   *
   * The database unique constraint handles concurrent duplicate
   * submissions safely. The method returns false when the email
   * is already registered.
   */
  async create(email: string): Promise<boolean> {
    const inserted = await db
      .insert(waitlistSubscribers)
      .values({ email })
      .onConflictDoNothing({
        target: waitlistSubscribers.email,
      })
      .returning({
        id: waitlistSubscribers.id,
      });

    return inserted.length > 0;
  }

  /**
   * Retrieves all waitlist subscribers.
   *
   * Newest registrations appear first.
   */
  async findAll() {
    return db
      .select({
        id: waitlistSubscribers.id,
        email: waitlistSubscribers.email,
        createdAt: waitlistSubscribers.createdAt,
      })
      .from(waitlistSubscribers)
      .orderBy(
        desc(waitlistSubscribers.createdAt),
        desc(waitlistSubscribers.id),
      );
  }
}

export const waitlistRepository = new WaitlistRepository();
