CREATE TABLE "sms_opt_outs" (
	"phone" text PRIMARY KEY NOT NULL,
	"opted_out_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source" text DEFAULT 'stop' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_log" ADD COLUMN "provider_id" text;--> statement-breakpoint
CREATE INDEX "notif_provider_id" ON "notification_log" USING btree ("provider_id");