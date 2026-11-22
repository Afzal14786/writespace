CREATE TABLE "article_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"article_id" uuid,
	"url" text NOT NULL,
	"public_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_id" uuid NOT NULL,
	"target_type" text NOT NULL,
	"target_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"details" text,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_reports_target_type_check" CHECK ("content_reports"."target_type" IN ('CONTENT_ITEM', 'COMMENT')),
	CONSTRAINT "content_reports_reason_check" CHECK ("content_reports"."reason" IN ('spam', 'harassment', 'hate_speech', 'misinformation', 'other')),
	CONSTRAINT "content_reports_status_check" CHECK ("content_reports"."status" IN ('open', 'reviewed', 'dismissed'))
);
--> statement-breakpoint
ALTER TABLE "comments" ADD COLUMN "moderation_status" text DEFAULT 'visible' NOT NULL;--> statement-breakpoint
ALTER TABLE "article_media" ADD CONSTRAINT "article_media_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_media" ADD CONSTRAINT "article_media_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "article_media_public_id_uidx" ON "article_media" USING btree ("public_id");--> statement-breakpoint
CREATE INDEX "article_media_article_idx" ON "article_media" USING btree ("article_id");--> statement-breakpoint
CREATE INDEX "article_media_user_created_idx" ON "article_media" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "content_reports_reporter_target_uidx" ON "content_reports" USING btree ("reporter_id","target_type","target_id");--> statement-breakpoint
CREATE INDEX "content_reports_status_created_idx" ON "content_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "content_reports_target_idx" ON "content_reports" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "content_items_author_type_status_updated_idx" ON "content_items" USING btree ("author_id","content_type","status","updated_at");--> statement-breakpoint
CREATE INDEX "posts_tag_gin_idx" ON "posts" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "articles_tags_gin_idx" ON "articles" USING gin ("tags");--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_moderation_status_check" CHECK ("comments"."moderation_status" IN ('visible', 'hidden_by_auto_mod', 'removed'));