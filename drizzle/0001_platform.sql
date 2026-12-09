CREATE TYPE "public"."org_status" AS ENUM('active', 'suspended');--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "hidden" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "slug" text;--> statement-breakpoint
UPDATE "orgs" SET "slug" = trim(both '-' from regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g')) || CASE WHEN (SELECT count(*) FROM "orgs" o2 WHERE trim(both '-' from regexp_replace(lower(o2."name"), '[^a-z0-9]+', '-', 'g')) = trim(both '-' from regexp_replace(lower("orgs"."name"), '[^a-z0-9]+', '-', 'g'))) > 1 THEN '-' || substr("id"::text, 1, 6) ELSE '' END;--> statement-breakpoint
ALTER TABLE "orgs" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "status" "org_status" DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "orgs" ADD CONSTRAINT "orgs_slug_unique" UNIQUE("slug");
