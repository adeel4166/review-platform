/* eslint-disable no-restricted-syntax */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/password";

const email = (process.env.ADMIN_EMAIL ?? "admin@reviewplatform.com").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (!password || password.length < 10) {
  console.error("ADMIN_PASSWORD env var is required (min 10 chars).");
  process.exit(1);
}

const prisma = new PrismaClient();
async function main() {
  const passwordHash = await hashPassword(password!);
  const u = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, emailVerifiedAt: new Date(), status: "ACTIVE" },
    create: {
      email,
      handle: "superadmin",
      displayName: "Platform Admin",
      emailVerifiedAt: new Date(),
      status: "ACTIVE",
      passwordHash,
      roles: {
        create: [
          { role: "SUPER_ADMIN", reason: "initial_owner" },
          { role: "ADMIN", reason: "initial_owner" },
        ],
      },
    },
    select: { id: true, email: true, handle: true },
  });
  console.log("ADMIN_READY:", JSON.stringify(u));
}
main().finally(() => prisma.$disconnect());
