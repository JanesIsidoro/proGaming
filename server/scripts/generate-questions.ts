/**
 * Bulk-generates the ~1500 question bank described in the product spec (§7) using the
 * Anthropic API with structured (tool-use) output, and writes directly to Postgres via
 * Prisma Client. Not run as part of the app build — invoke manually once you have an
 * ANTHROPIC_API_KEY and DATABASE_URL pointed at the database you want populated:
 *
 *   ANTHROPIC_API_KEY=sk-... npm run generate-questions
 */
import Anthropic from "@anthropic-ai/sdk";
import { PrismaClient, Difficulty } from "@prisma/client";

const prisma = new PrismaClient();
const anthropic = new Anthropic();

const MODEL = "claude-sonnet-5";
const BATCH_SIZE = 30; // within the spec's 25-50 questions/request range

const SYSTEM_PROMPT = `You are an expert programming educator and technical question author.
Your task is to generate an array of multiple-choice questions focused on reading and interpreting code.

STRICT RULES:
1. The code in 'codeSnippet' must be syntactically correct in the specified language (unless the question is explicitly about spotting a syntax error).
2. Provide EXACTLY 4 answer options. Only ONE option may be correct.
3. Incorrect options (distractors) must represent real, common beginner mistakes (e.g. mutability, type coercion, scope, off-by-one errors).
4. The 'explanation' field must be concise, explaining why the correct option is right and what the trick in the code was.
5. Format the code in 'codeSnippet' readably and with proper indentation.
6. Write all text in English.`;

const QUESTION_TOOL: Anthropic.Tool = {
  name: "submit_questions",
  description: "Submit a batch of generated multiple-choice programming questions.",
  input_schema: {
    type: "object",
    properties: {
      questions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string", description: "The question prompt shown above the code snippet." },
            codeSnippet: { type: ["string", "null"], description: "Code the question refers to, or null if none." },
            language: { type: ["string", "null"], description: "e.g. javascript, python, sql, css, or null." },
            options: {
              type: "array",
              items: { type: "string" },
              minItems: 4,
              maxItems: 4,
              description: "Exactly 4 answer options.",
            },
            correctOptionIndex: { type: "integer", minimum: 0, maximum: 3 },
            explanation: { type: "string" },
          },
          required: ["title", "codeSnippet", "language", "options", "correctOptionIndex", "explanation"],
        },
      },
    },
    required: ["questions"],
  },
};

interface GeneratedQuestion {
  title: string;
  codeSnippet: string | null;
  language: string | null;
  options: string[];
  correctOptionIndex: number;
  explanation: string;
}

/** Spec §7.2 distribution matrix. Time limits follow the same convention as seed-mock.json. */
const DISTRIBUTION: { categorySlug: string; categoryName: string; difficulty: Difficulty; count: number }[] = [
  { categorySlug: "javascript", categoryName: "JavaScript / TypeScript", difficulty: "EASY", count: 100 },
  { categorySlug: "javascript", categoryName: "JavaScript / TypeScript", difficulty: "MEDIUM", count: 150 },
  { categorySlug: "javascript", categoryName: "JavaScript / TypeScript", difficulty: "HARD", count: 100 },
  { categorySlug: "python", categoryName: "Python", difficulty: "EASY", count: 100 },
  { categorySlug: "python", categoryName: "Python", difficulty: "MEDIUM", count: 150 },
  { categorySlug: "python", categoryName: "Python", difficulty: "HARD", count: 100 },
  { categorySlug: "html-css", categoryName: "HTML / CSS & Web", difficulty: "EASY", count: 100 },
  { categorySlug: "html-css", categoryName: "HTML / CSS & Web", difficulty: "MEDIUM", count: 100 },
  { categorySlug: "html-css", categoryName: "HTML / CSS & Web", difficulty: "HARD", count: 50 },
  { categorySlug: "sql", categoryName: "SQL & Databases", difficulty: "EASY", count: 50 },
  { categorySlug: "sql", categoryName: "SQL & Databases", difficulty: "MEDIUM", count: 100 },
  { categorySlug: "sql", categoryName: "SQL & Databases", difficulty: "HARD", count: 50 },
  { categorySlug: "dsa", categoryName: "Data Structures & Algorithms", difficulty: "EASY", count: 50 },
  { categorySlug: "dsa", categoryName: "Data Structures & Algorithms", difficulty: "MEDIUM", count: 120 },
  { categorySlug: "dsa", categoryName: "Data Structures & Algorithms", difficulty: "HARD", count: 80 },
  { categorySlug: "logic", categoryName: "Logic & Code Gotchas", difficulty: "EASY", count: 30 },
  { categorySlug: "logic", categoryName: "Logic & Code Gotchas", difficulty: "MEDIUM", count: 40 },
  { categorySlug: "logic", categoryName: "Logic & Code Gotchas", difficulty: "HARD", count: 30 },
];

const TIME_LIMIT_BY_DIFFICULTY: Record<Difficulty, number> = { EASY: 15, MEDIUM: 20, HARD: 25 };

async function generateBatch(categoryName: string, difficulty: Difficulty, count: number): Promise<GeneratedQuestion[]> {
  const message = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 8192,
    system: SYSTEM_PROMPT,
    tools: [QUESTION_TOOL],
    tool_choice: { type: "tool", name: "submit_questions" },
    messages: [
      {
        role: "user",
        content: `Generate exactly ${count} multiple-choice questions in the category "${categoryName}", difficulty level "${difficulty}". Do not repeat concepts across the questions in this batch.`,
      },
    ],
  });

  const toolUse = message.content.find((block): block is Anthropic.ToolUseBlock => block.type === "tool_use");
  if (!toolUse) throw new Error("Model response did not include a tool_use block.");
  const { questions } = toolUse.input as { questions: GeneratedQuestion[] };
  return questions;
}

async function main() {
  const slugToCategoryId = new Map<string, string>();
  for (const { categorySlug, categoryName } of DISTRIBUTION) {
    if (slugToCategoryId.has(categorySlug)) continue;
    const category = await prisma.category.upsert({
      where: { slug: categorySlug },
      update: { name: categoryName },
      create: { slug: categorySlug, name: categoryName },
    });
    slugToCategoryId.set(categorySlug, category.id);
  }

  let totalInserted = 0;

  for (const { categorySlug, categoryName, difficulty, count } of DISTRIBUTION) {
    const categoryId = slugToCategoryId.get(categorySlug)!;
    const batchCount = Math.ceil(count / BATCH_SIZE);

    for (let batch = 0; batch < batchCount; batch++) {
      const remaining = count - batch * BATCH_SIZE;
      const batchSize = Math.min(BATCH_SIZE, remaining);

      console.log(`[${categoryName} / ${difficulty}] batch ${batch + 1}/${batchCount} (${batchSize} questions)...`);
      const questions = await generateBatch(categoryName, difficulty, batchSize);

      for (const q of questions) {
        if (q.options.length !== 4) {
          console.warn(`  skipping malformed question (expected 4 options, got ${q.options.length}): "${q.title}"`);
          continue;
        }
        await prisma.question.create({
          data: {
            title: q.title,
            codeSnippet: q.codeSnippet,
            language: q.language,
            difficulty,
            options: q.options,
            correctOptionIndex: q.correctOptionIndex,
            timeLimitSeconds: TIME_LIMIT_BY_DIFFICULTY[difficulty],
            explanation: q.explanation,
            categoryId,
          },
        });
        totalInserted += 1;
      }
    }
  }

  console.log(`Done. Inserted ${totalInserted} questions.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
