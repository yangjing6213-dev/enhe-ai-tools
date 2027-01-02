CREATE TABLE "customer_support_messages" (
    "id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "email" TEXT,
    "locale" TEXT NOT NULL,
    "page_path" TEXT NOT NULL,
    "email_status" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_support_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "customer_support_messages_created_at_id_idx" ON "customer_support_messages"("created_at", "id");
