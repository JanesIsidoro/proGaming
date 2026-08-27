import { PrismaClient } from "@prisma/client";
import type { Category, Question } from "@shared/types/question";
import type { DifficultyFilter } from "@shared/types/room";

const prisma = new PrismaClient();

export async function getCategories(): Promise<Category[]> {
  const categories = await prisma.category.findMany({ orderBy: { name: "asc" } });
  return categories.map(({ id, name, slug }) => ({ id, name, slug }));
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export async function getRandomQuestions(
  categoryIds: string[],
  difficulty: DifficultyFilter,
  count: number,
): Promise<Question[]> {
  const where = {
    categoryId: { in: categoryIds },
    ...(difficulty === "MIXED" ? {} : { difficulty }),
  };

  const candidates = await prisma.question.findMany({ where });
  return shuffle(candidates).slice(0, count);
}
