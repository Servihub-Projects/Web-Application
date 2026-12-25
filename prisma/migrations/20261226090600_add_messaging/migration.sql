-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "clientId" TEXT,
ADD COLUMN     "providerId" TEXT;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "dismissedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "StoredFile" ADD COLUMN     "messageId" TEXT;

-- Link existing conversations to their client and provider, keeping the most recent one of each pair.
UPDATE "Conversation" SET "clientId" = pair."clientId", "providerId" = pair."providerId"
FROM (
    SELECT DISTINCT ON (client."id", provider."id")
        conversation."id", client."id" AS "clientId", provider."id" AS "providerId"
    FROM "Conversation" conversation
    JOIN "User" client ON client."id" = ANY (conversation."participants") AND client."role" = 'CLIENT'
    JOIN "User" provider ON provider."id" = ANY (conversation."participants") AND provider."role" = 'PROVIDER'
    WHERE cardinality(conversation."participants") = 2
    ORDER BY client."id", provider."id", conversation."lastMessageAt" DESC, conversation."id"
) pair
WHERE "Conversation"."id" = pair."id";

-- DropIndex
DROP INDEX "Message_conversationId_idx";

-- CreateIndex
CREATE INDEX "Message_conversationId_createdAt_idx" ON "Message"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "Conversation_providerId_idx" ON "Conversation"("providerId");

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_clientId_providerId_key" ON "Conversation"("clientId", "providerId");

-- CreateIndex
CREATE UNIQUE INDEX "StoredFile_messageId_key" ON "StoredFile"("messageId");

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE SET NULL ON UPDATE CASCADE;
