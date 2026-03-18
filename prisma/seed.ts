import { PrismaClient } from "@prisma/client";
import { randomBytes } from "crypto";

const prisma = new PrismaClient();

async function main() {
  const key = `lp_${randomBytes(24).toString("hex")}`;

  const apiKey = await prisma.apiKey.upsert({
    where: { key },
    update: {},
    create: {
      key,
      name: "Default Development Key",
    },
  });

  console.log(`\nAPI Key created: ${apiKey.key}`);
  console.log(`Use this in your requests as: x-api-key: ${apiKey.key}\n`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
