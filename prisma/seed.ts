import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("123456", 10);

  for (let i = 1; i <= 15; i++) {
    const username = `student${i}`;
    await prisma.user.upsert({
      where: { username },
      update: { password: passwordHash },
      create: {
        username,
        password: passwordHash,
      },
    });
  }

  console.log("Seed: student1～student15，密码均为 123456");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
