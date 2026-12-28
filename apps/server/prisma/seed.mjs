import { PrismaClient } from '@prisma/client';
import { DAILY_QUESTIONS } from '@lovesync/shared/questions';

const prisma = new PrismaClient();

async function main() {
  console.log(`Seeding ${DAILY_QUESTIONS.length} daily questions...`);
  for (let i = 0; i < DAILY_QUESTIONS.length; i++) {
    const entry = DAILY_QUESTIONS[i];
    const dayOfYear = i + 1;
    await prisma.dailyQuestion.upsert({
      where: { dayOfYear },
      update: { questionDe: entry.de, questionEn: entry.en },
      create: { dayOfYear, questionDe: entry.de, questionEn: entry.en },
    });
  }
  console.log('Seed completed.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
