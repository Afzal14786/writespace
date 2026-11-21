import { pgTable, uuid, varchar, timestamp } from "drizzle-orm/pg-core";

export const waitlistSubscribers = pgTable("waitlist_subscribers", {
  id: uuid("id").defaultRandom().primaryKey(),

  // Store normalized email addresses to avoid duplicate registrations
  // caused by differences in capitalization or surrounding whitespace.
  email: varchar("email", { length: 254 })
    .notNull()
    .unique("waitlist_subscribers_email_unique"),

  // Records when the visitor joined the waitlist.
  createdAt: timestamp("created_at", {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),
});

export type WaitlistSubscriber = typeof waitlistSubscribers.$inferSelect;

export type NewWaitlistSubscriber = typeof waitlistSubscribers.$inferInsert;
