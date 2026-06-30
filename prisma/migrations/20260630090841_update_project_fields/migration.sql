/*
  Warnings:

  - You are about to drop the column `sshKeyPath` on the `Project` table. All the data in the column will be lost.
  - You are about to drop the column `githubEmail` on the `User` table. All the data in the column will be lost.
  - Added the required column `deploySecret` to the `Project` table without a default value. This is not possible if the table is not empty.
  - Added the required column `port` to the `Project` table without a default value. This is not possible if the table is not empty.
  - Added the required column `sshPrivateKey` to the `Project` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "User_githubEmail_key";

-- AlterTable
ALTER TABLE "Project" DROP COLUMN "sshKeyPath",
ADD COLUMN     "deploySecret" TEXT NOT NULL,
ADD COLUMN     "port" INTEGER NOT NULL,
ADD COLUMN     "sshPrivateKey" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "User" DROP COLUMN "githubEmail";
