ALTER TABLE "worker_links" ADD COLUMN "contractor_ack_at" timestamp with time zone;--> statement-breakpoint
-- Wording update in each org's saved walker rules / Canada notice: "post" → "site", liquidator → consultant.
UPDATE "orgs" SET "settings" = jsonb_set(jsonb_set(jsonb_set(jsonb_set("settings",
  '{shiftRulesEn}', to_jsonb(replace(replace("settings"->>'shiftRulesEn', 'I''m on post', 'I''m on site'), 'store/liquidator', 'store/consultant'))),
  '{shiftRulesEs}', to_jsonb(replace(replace("settings"->>'shiftRulesEs', 'Estoy en mi puesto', 'Estoy en el sitio'), 'tienda/liquidador', 'tienda/consultor'))),
  '{canadaConsentEn}', to_jsonb(replace("settings"->>'canadaConsentEn', 'the liquidator for this sale', 'the consultant for this sale'))),
  '{canadaConsentEs}', to_jsonb(replace("settings"->>'canadaConsentEs', 'el liquidador de esta venta', 'el consultor de esta venta')))
WHERE "settings"->>'shiftRulesEn' IS NOT NULL AND "settings"->>'shiftRulesEs' IS NOT NULL AND "settings"->>'canadaConsentEn' IS NOT NULL AND "settings"->>'canadaConsentEs' IS NOT NULL;
