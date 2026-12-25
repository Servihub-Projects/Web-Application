-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "completionRequestedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "dedupeKey" TEXT,
ADD COLUMN     "emailedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Booking_status_completionRequestedAt_idx" ON "Booking"("status", "completionRequestedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");

-- Earlier versions left jobs out of step with their bookings: finished jobs stayed assigned, a losing
-- provider's withdrawal could reopen an assigned job, and losing proposals were never closed.
UPDATE "JobRequest" SET "status" = 'COMPLETED'
WHERE "status" <> 'COMPLETED'
  AND EXISTS (SELECT 1 FROM "Booking" WHERE "jobRequestId" = "JobRequest"."id" AND "status" = 'COMPLETED');

UPDATE "JobRequest" SET "status" = 'ASSIGNED'
WHERE "status" IN ('OPEN', 'CLOSED')
  AND EXISTS (
    SELECT 1 FROM "Booking"
    WHERE "jobRequestId" = "JobRequest"."id" AND "status" IN ('ACCEPTED', 'IN_PROGRESS', 'DISPUTED')
  );

UPDATE "Booking" SET "status" = 'DECLINED'
FROM "JobRequest"
WHERE "Booking"."jobRequestId" = "JobRequest"."id"
  AND "Booking"."status" = 'PROPOSAL_SENT'
  AND "JobRequest"."status" <> 'OPEN';
