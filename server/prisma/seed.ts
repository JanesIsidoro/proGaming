import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { PrismaClient, Difficulty } from "@prisma/client";

const prisma = new PrismaClient();

interface SeedQuestion {
  categorySlug: string;
  title: string;
  codeSnippet: string | null;
  language: string | null;
  difficulty: Difficulty;
  options: string[];
  correctOptionIndex: number;
  timeLimitSeconds: number;
  explanation: string | null;
}

interface SeedFile {
  categories: { slug: string; name: string }[];
  questions: SeedQuestion[];
}

async function main() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const seedPath = path.resolve(__dirname, "../../seed-mock.json");
  const seed: SeedFile = JSON.parse(readFileSync(seedPath, "utf-8"));

  const slugToId = new Map<string, string>();
  for (const category of seed.categories) {
    const created = await prisma.category.upsert({
      where: { slug: category.slug },
      update: { name: category.name },
      create: { slug: category.slug, name: category.name },
    });
    slugToId.set(category.slug, created.id);
  }

  await prisma.question.deleteMany({});

  for (const question of seed.questions) {
    const categoryId = slugToId.get(question.categorySlug);
    if (!categoryId) {
      throw new Error(`Unknown categorySlug "${question.categorySlug}" in seed-mock.json`);
    }
    await prisma.question.create({
      data: {
        title: question.title,
        codeSnippet: question.codeSnippet,
        language: question.language,
        difficulty: question.difficulty,
        options: question.options,
        correctOptionIndex: question.correctOptionIndex,
        timeLimitSeconds: question.timeLimitSeconds,
        explanation: question.explanation,
        categoryId,
      },
    });
  }

  console.log(`Seeded ${seed.categories.length} categories and ${seed.questions.length} questions.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
