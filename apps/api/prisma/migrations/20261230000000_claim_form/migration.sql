ALTER TYPE "ExpenseCategory" ADD VALUE 'HOTEL';
ALTER TYPE "ExpenseCategory" ADD VALUE 'LOCAL_TRANSPORT';
ALTER TYPE "ExpenseCategory" ADD VALUE 'FUEL';

CREATE TYPE "TravelType" AS ENUM ('WITHOUT_BREAKFAST', 'WITH_BREAKFAST');

ALTER TABLE "User"
  ADD COLUMN "employeeNo" TEXT,
  ADD COLUMN "position" TEXT,
  ADD COLUMN "department" TEXT,
  ADD COLUMN "costCenter" TEXT,
  ADD COLUMN "approverName" TEXT;

ALTER TABLE "TravelRequest"
  ADD COLUMN "origin" TEXT,
  ADD COLUMN "startTime" TEXT,
  ADD COLUMN "endTime" TEXT,
  ADD COLUMN "travelType" "TravelType",
  ADD COLUMN "requestNo" TEXT,
  ADD COLUMN "notice" TEXT,
  ADD COLUMN "notes" TEXT;

ALTER TABLE "ExpenseItem" ADD COLUMN "quantity" DECIMAL(8,2);
