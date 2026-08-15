export type Difficulty = "EASY" | "MEDIUM" | "HARD";

export interface Category {
  id: string;
  name: string;
  slug: string;
}

/** Full question record, including the answer. Server-only — never sent to players before reveal. */
export interface Question {
  id: string;
  title: string;
  codeSnippet: string | null;
  language: string | null;
  difficulty: Difficulty;
  options: string[];
  correctOptionIndex: number;
  timeLimitSeconds: number;
  explanation: string | null;
  categoryId: string;
}

/** Question shape sent to clients while a round is live — answer withheld until reveal. */
export type PublicQuestion = Omit<Question, "correctOptionIndex" | "explanation">;

export function toPublicQuestion(question: Question): PublicQuestion {
  const { correctOptionIndex: _correctOptionIndex, explanation: _explanation, ...publicQuestion } = question;
  return publicQuestion;
}
