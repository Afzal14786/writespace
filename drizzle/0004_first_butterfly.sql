CREATE TABLE "account_appeals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"account_status_snapshot" text NOT NULL,
	"suspension_reason_snapshot" text,
	"message" text NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_appeals_status_check" CHECK ("account_appeals"."status" IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "auth_challenges" DROP CONSTRAINT "auth_challenges_purpose_check";--> statement-breakpoint
ALTER TABLE "content_items" ADD COLUMN "moderation_status" text DEFAULT 'visible' NOT NULL;--> statement-breakpoint
ALTER TABLE "content_items" ADD COLUMN "moderation_reason" text;--> statement-breakpoint
ALTER TABLE "content_items" ADD COLUMN "moderated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_items" ADD COLUMN "moderated_by" uuid;--> statement-breakpoint
ALTER TABLE "comments" ADD COLUMN "moderation_reason" text;--> statement-breakpoint
ALTER TABLE "comments" ADD COLUMN "moderated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "comments" ADD COLUMN "moderated_by" uuid;--> statement-breakpoint
ALTER TABLE "content_reports" ADD COLUMN "reviewed_by" uuid;--> statement-breakpoint
ALTER TABLE "content_reports" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_reports" ADD COLUMN "resolution_action" text;--> statement-breakpoint
ALTER TABLE "content_reports" ADD COLUMN "resolution_note" text;--> statement-breakpoint
ALTER TABLE "account_appeals" ADD CONSTRAINT "account_appeals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_appeals" ADD CONSTRAINT "account_appeals_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "account_appeals_one_pending_per_user_uidx" ON "account_appeals" USING btree ("user_id") WHERE "account_appeals"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "account_appeals_status_created_idx" ON "account_appeals" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "account_appeals_user_created_idx" ON "account_appeals" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "content_items" ADD CONSTRAINT "content_items_moderated_by_users_id_fk" FOREIGN KEY ("moderated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_moderated_by_users_id_fk" FOREIGN KEY ("moderated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_items_moderation_status_updated_idx" ON "content_items" USING btree ("moderation_status","updated_at");--> statement-breakpoint
ALTER TABLE "auth_challenges" ADD CONSTRAINT "auth_challenges_purpose_check" CHECK ("auth_challenges"."purpose" IN (
        'registration',
        'email_verification',
        'password_reset',
        'email_change',
        'account_appeal'
      ));--> statement-breakpoint
ALTER TABLE "content_items" ADD CONSTRAINT "content_items_moderation_status_check" CHECK ("content_items"."moderation_status" IN ('visible', 'removed'));--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_resolution_action_check" CHECK ("content_reports"."resolution_action" IS NULL OR "content_reports"."resolution_action" IN (
        'none',
        'hide_target',
        'delete_target',
        'hide_and_suspend_author'
      ));