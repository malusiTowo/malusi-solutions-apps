CREATE TABLE "contact_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"company" text,
	"service" text,
	"budget" text,
	"message" text NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"policy_version" text NOT NULL,
	"status" text DEFAULT 'received' NOT NULL,
	"notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_leads_submission_id_unique" UNIQUE("submission_id")
);
--> statement-breakpoint
CREATE TABLE "contact_rate_limits" (
	"key" text NOT NULL,
	"window_ends_at" timestamp with time zone NOT NULL,
	"hits" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "contact_rate_limits_key_window_ends_at_pk" PRIMARY KEY("key","window_ends_at")
);
--> statement-breakpoint
CREATE INDEX "contact_leads_created_at_idx" ON "contact_leads" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "contact_rate_limits_window_ends_at_idx" ON "contact_rate_limits" USING btree ("window_ends_at");