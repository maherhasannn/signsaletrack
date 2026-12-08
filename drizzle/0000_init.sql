CREATE TYPE "public"."approval_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."deal_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."member_role" AS ENUM('owner', 'regional', 'assistant', 'liquidator');--> statement-breakpoint
CREATE TYPE "public"."member_status" AS ENUM('invited', 'active', 'disabled');--> statement-breakpoint
CREATE TYPE "public"."photo_kind" AS ENUM('signin_sheet', 'signs', 'signout_sheet');--> statement-breakpoint
CREATE TYPE "public"."worker_status" AS ENUM('pending', 'active', 'blocked');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attendance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slot_id" uuid NOT NULL,
	"worker_id" uuid NOT NULL,
	"deal_store_id" uuid NOT NULL,
	"attempt" integer DEFAULT 1 NOT NULL,
	"status" "approval_status" DEFAULT 'pending' NOT NULL,
	"name_entered" text NOT NULL,
	"clock_in_at" timestamp with time zone NOT NULL,
	"clock_out_at" timestamp with time zone,
	"adjusted_in_at" timestamp with time zone,
	"adjusted_out_at" timestamp with time zone,
	"adjust_reason" text,
	"adjusted_by_member_id" uuid,
	"reviewed_by_member_id" uuid,
	"reviewed_at" timestamp with time zone,
	"reject_reason" text,
	"checkin_lat" double precision,
	"checkin_lng" double precision,
	"checkin_accuracy" double precision,
	"checkin_distance_m" double precision,
	"clockout_lat" double precision,
	"clockout_lng" double precision,
	"clockout_accuracy" double precision,
	"clockout_distance_m" double precision,
	"flags" text[] DEFAULT '{}' NOT NULL,
	"last_ping_at" timestamp with time zone,
	"long_shift_alerted_at" timestamp with time zone,
	"location_purged_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_slot_id_unique" UNIQUE("slot_id")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"actor_member_id" uuid,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"data" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deal_stores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"deal_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"liquidator_company_id" uuid,
	"liquidator_member_id" uuid,
	"consultant_name" text,
	"consultant_email" text,
	"consultant_phone" text,
	"rep_raw" text,
	"rep_member_id" uuid,
	"approver_member_id" uuid,
	"discount_message" text,
	"banner" text,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "deals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"brand" text NOT NULL,
	"start_date" date,
	"end_date" date,
	"status" "deal_status" DEFAULT 'draft' NOT NULL,
	"source_file_name" text,
	"draft" jsonb,
	"created_by_member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "liquidator_companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"user_id" text,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"role" "member_role" NOT NULL,
	"status" "member_status" DEFAULT 'invited' NOT NULL,
	"parent_member_id" uuid,
	"liquidator_company_id" uuid,
	"invite_token_hash" text,
	"invited_by_member_id" uuid,
	"notify_prefs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"joined_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "notification_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"to" text NOT NULL,
	"event" text NOT NULL,
	"subject" text,
	"body" text NOT NULL,
	"status" text NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "orgs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"settings" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attendance_id" uuid NOT NULL,
	"attempt" integer DEFAULT 1 NOT NULL,
	"kind" "photo_kind" NOT NULL,
	"blob_path" text,
	"captured_at" timestamp with time zone NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"accuracy" double precision,
	"distance_m" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"purged_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "pings" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"attendance_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"accuracy" double precision,
	"distance_m" double precision
);
--> statement-breakpoint
CREATE TABLE "rep_aliases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"alias" text NOT NULL,
	"member_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"deal_store_id" uuid NOT NULL,
	"date" date NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"position" integer NOT NULL,
	"worker_id" uuid,
	"assigned_by_member_id" uuid,
	"no_show_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "stores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"brand" text NOT NULL,
	"store_number" text NOT NULL,
	"location_name" text,
	"address" text NOT NULL,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"zip" text,
	"country" text DEFAULT 'US' NOT NULL,
	"timezone" text NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"geocoded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "worker_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"worker_id" uuid NOT NULL,
	"deal_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_sent_at" timestamp with time zone,
	"send_count" integer DEFAULT 0 NOT NULL,
	"rules_accepted_at" timestamp with time zone,
	"consent_at" timestamp with time zone,
	CONSTRAINT "worker_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "worker_managers" (
	"worker_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"delegate_member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "worker_managers_worker_id_member_id_pk" PRIMARY KEY("worker_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "workers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"email" text,
	"city" text,
	"state" text,
	"country" text DEFAULT 'US',
	"language" text DEFAULT 'en' NOT NULL,
	"status" "worker_status" DEFAULT 'active' NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"requested_manager_member_id" uuid,
	"first_shift_store_id" uuid,
	"sms_consent_at" timestamp with time zone,
	"notes" text,
	"created_by_member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_slot_id_slots_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."slots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_worker_id_workers_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."workers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_deal_store_id_deal_stores_id_fk" FOREIGN KEY ("deal_store_id") REFERENCES "public"."deal_stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_stores" ADD CONSTRAINT "deal_stores_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_stores" ADD CONSTRAINT "deal_stores_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_stores" ADD CONSTRAINT "deal_stores_liquidator_company_id_liquidator_companies_id_fk" FOREIGN KEY ("liquidator_company_id") REFERENCES "public"."liquidator_companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_stores" ADD CONSTRAINT "deal_stores_liquidator_member_id_members_id_fk" FOREIGN KEY ("liquidator_member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_stores" ADD CONSTRAINT "deal_stores_rep_member_id_members_id_fk" FOREIGN KEY ("rep_member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_stores" ADD CONSTRAINT "deal_stores_approver_member_id_members_id_fk" FOREIGN KEY ("approver_member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deals" ADD CONSTRAINT "deals_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liquidator_companies" ADD CONSTRAINT "liquidator_companies_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_attendance_id_attendance_id_fk" FOREIGN KEY ("attendance_id") REFERENCES "public"."attendance"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pings" ADD CONSTRAINT "pings_attendance_id_attendance_id_fk" FOREIGN KEY ("attendance_id") REFERENCES "public"."attendance"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rep_aliases" ADD CONSTRAINT "rep_aliases_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rep_aliases" ADD CONSTRAINT "rep_aliases_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slots" ADD CONSTRAINT "slots_deal_store_id_deal_stores_id_fk" FOREIGN KEY ("deal_store_id") REFERENCES "public"."deal_stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slots" ADD CONSTRAINT "slots_worker_id_workers_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."workers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stores" ADD CONSTRAINT "stores_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_links" ADD CONSTRAINT "worker_links_worker_id_workers_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."workers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_links" ADD CONSTRAINT "worker_links_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_managers" ADD CONSTRAINT "worker_managers_worker_id_workers_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."workers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_managers" ADD CONSTRAINT "worker_managers_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_managers" ADD CONSTRAINT "worker_managers_delegate_member_id_members_id_fk" FOREIGN KEY ("delegate_member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workers" ADD CONSTRAINT "workers_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workers" ADD CONSTRAINT "workers_first_shift_store_id_stores_id_fk" FOREIGN KEY ("first_shift_store_id") REFERENCES "public"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attendance_worker" ON "attendance" USING btree ("worker_id");--> statement-breakpoint
CREATE INDEX "attendance_deal_store" ON "attendance" USING btree ("deal_store_id");--> statement-breakpoint
CREATE INDEX "attendance_status" ON "attendance" USING btree ("status");--> statement-breakpoint
CREATE INDEX "attendance_clock_in" ON "attendance" USING btree ("clock_in_at");--> statement-breakpoint
CREATE INDEX "audit_org_created" ON "audit_log" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_entity" ON "audit_log" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "deal_stores_deal_store" ON "deal_stores" USING btree ("deal_id","store_id");--> statement-breakpoint
CREATE INDEX "deal_stores_rep" ON "deal_stores" USING btree ("rep_member_id");--> statement-breakpoint
CREATE INDEX "deal_stores_liq" ON "deal_stores" USING btree ("liquidator_member_id");--> statement-breakpoint
CREATE INDEX "deals_org_status" ON "deals" USING btree ("org_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "liq_company_org_code" ON "liquidator_companies" USING btree ("org_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "members_org_email" ON "members" USING btree ("org_id","email");--> statement-breakpoint
CREATE INDEX "members_user" ON "members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "members_parent" ON "members" USING btree ("parent_member_id");--> statement-breakpoint
CREATE INDEX "notif_org_created" ON "notification_log" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "photos_attendance" ON "photos" USING btree ("attendance_id");--> statement-breakpoint
CREATE INDEX "photos_created" ON "photos" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "pings_attendance" ON "pings" USING btree ("attendance_id");--> statement-breakpoint
CREATE INDEX "pings_at" ON "pings" USING btree ("at");--> statement-breakpoint
CREATE UNIQUE INDEX "rep_alias_org_alias" ON "rep_aliases" USING btree ("org_id","alias");--> statement-breakpoint
CREATE UNIQUE INDEX "slots_unique" ON "slots" USING btree ("deal_store_id","date","position");--> statement-breakpoint
CREATE INDEX "slots_worker" ON "slots" USING btree ("worker_id");--> statement-breakpoint
CREATE INDEX "slots_starts" ON "slots" USING btree ("starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "stores_org_brand_number" ON "stores" USING btree ("org_id","brand","store_number");--> statement-breakpoint
CREATE INDEX "worker_links_worker_deal" ON "worker_links" USING btree ("worker_id","deal_id");--> statement-breakpoint
CREATE INDEX "wm_member" ON "worker_managers" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "workers_org" ON "workers" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "workers_phone" ON "workers" USING btree ("org_id","phone");--> statement-breakpoint
CREATE INDEX "workers_email" ON "workers" USING btree ("org_id","email");