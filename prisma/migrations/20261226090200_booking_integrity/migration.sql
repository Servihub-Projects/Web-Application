-- Existing duplicate bookings make the unique indexes below fail. The transaction undoes the whole
-- migration in that case, so it can be run again once the duplicates are resolved.
BEGIN;

-- DropForeignKey
ALTER TABLE "Booking" DROP CONSTRAINT "Booking_jobRequestId_fkey";

-- CreateIndex
CREATE UNIQUE INDEX "Booking_one_active_per_job" ON "Booking"("jobRequestId") WHERE (status = ANY (ARRAY['ACCEPTED'::"BookingStatus", 'IN_PROGRESS'::"BookingStatus", 'COMPLETED_PENDING_CONFIRMATION'::"BookingStatus", 'DISPUTED'::"BookingStatus", 'COMPLETED'::"BookingStatus"]));

-- CreateIndex
CREATE UNIQUE INDEX "Booking_one_open_proposal" ON "Booking"("jobRequestId", "providerId") WHERE (status = 'PROPOSAL_SENT'::"BookingStatus");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_one_open_direct_hire" ON "Booking"("clientId", "serviceId") WHERE ("initiatedBy" = 'CLIENT'::"BookingInitiator" AND status = ANY (ARRAY['PENDING'::"BookingStatus", 'ACCEPTED'::"BookingStatus", 'IN_PROGRESS'::"BookingStatus", 'COMPLETED_PENDING_CONFIRMATION'::"BookingStatus", 'DISPUTED'::"BookingStatus"]));

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_jobRequestId_fkey" FOREIGN KEY ("jobRequestId") REFERENCES "JobRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
