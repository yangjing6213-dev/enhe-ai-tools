BEGIN;

ALTER TABLE "tools" ADD COLUMN "is_member_only" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "memberships" ADD COLUMN "source_order_id" TEXT, ADD COLUMN "first_used_at" TIMESTAMP(3);
CREATE UNIQUE INDEX "memberships_source_order_id_key" ON "memberships"("source_order_id");
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_source_order_id_fkey"
  FOREIGN KEY ("source_order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "vip_plans" ("id", "name", "duration_days", "price", "status", "sort_order", "updated_at")
VALUES
  ('enhe-member-advanced-v1', '高级会员', 30, 99.00, 'active', 10, CURRENT_TIMESTAMP),
  ('enhe-member-super-v1', '超级会员', 90, 199.00, 'active', 20, CURRENT_TIMESTAMP),
  ('enhe-member-ultimate-v1', '至尊会员', 0, 299.00, 'active', 30, CURRENT_TIMESTAMP);

COMMIT;
