-- AlterTable: Add ON DELETE CASCADE to financial_records → shift_confirmations FK
ALTER TABLE "financial_records" DROP CONSTRAINT "financial_records_confirmationId_fkey";
ALTER TABLE "financial_records" ADD CONSTRAINT "financial_records_confirmationId_fkey" FOREIGN KEY ("confirmationId") REFERENCES "shift_confirmations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
