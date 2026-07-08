-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "ghcrToken" TEXT,
ADD COLUMN     "ghcrUsername" TEXT,
ADD COLUMN     "isPrivate" BOOLEAN NOT NULL DEFAULT false;
