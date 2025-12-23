import type { LlmModelId, ProviderResult } from "../types";

/**
 * Very simple whitespace tokenizer.
 */
const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

/**
 * Compute Jaccard similarity between two token sets.
 */
const jaccard = (a: string[], b: string[]): number => {
  if (a.length === 0 && b.length === 0) return 1;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  if (union === 0) return 0;
  return intersection / union;
};

/**
 * Compute agreement scores between providers based purely on their outputs.
 *
 * For each provider, we compute the average Jaccard similarity between its
 * tokenized output and all the other providers' outputs.
 */
export const computeAgreementScores = (
  textsByProvider: { providerId: string; text: string }[]
): Record<string, number> => {
  const tokensByProvider = textsByProvider.map(({ providerId, text }) => ({
    providerId,
    tokens: tokenize(text),
  }));

  const scores: Record<string, number> = {};

  for (const { providerId, tokens } of tokensByProvider) {
    if (tokensByProvider.length === 1) {
      scores[providerId] = 1;
      continue;
    }
    let total = 0;
    let count = 0;
    for (const other of tokensByProvider) {
      if (other.providerId === providerId) continue;
      total += jaccard(tokens, other.tokens);
      count++;
    }
    scores[providerId] = count > 0 ? total / count : 0;
  }

  return scores;
};

/**
 * Build a simple "consensus" text by choosing, for each position, the token
 * that appears most frequently across providers.
 *
 * This is a crude consensus, but works well enough for a development tool.
 */
export const buildConsensusText = (texts: string[]): string => {
  const tokenized = texts.map(tokenize);
  const maxLen = Math.max(...tokenized.map((t) => t.length));
  const consensusTokens: string[] = [];

  for (let i = 0; i < maxLen; i++) {
    const counts = new Map<string, number>();
    for (const tokens of tokenized) {
      const token = tokens[i];
      if (!token) continue;
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
    if (counts.size === 0) continue;
    let bestToken = "";
    let bestCount = -1;
    for (const [token, count] of counts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestToken = token;
      }
    }
    if (bestToken) consensusTokens.push(bestToken);
  }

  return consensusTokens.join(" ");
};

/**
 * Placeholder for a true "judge" model that compares OCR text to the original
 * PDF (e.g. using a multimodal model like Gemini).
 *
 * For now this returns a heuristic score based on text length and diversity,
 * so you have a working end‑to‑end system. Swap out the implementation to
 * call a real judge API when you're ready.
 */
export const judgeAgainstOriginalStub = async (
  _originalPdf: Buffer,
  text: string,
  _llmModel: LlmModelId
): Promise<number> => {
  const tokens = tokenize(text);
  if (tokens.length === 0) return 0;

  const uniqueTokens = new Set(tokens).size;

  // Heuristic: reward reasonable length and diversity.
  const lengthScore = Math.min(tokens.length / 200, 1); // 200+ tokens => good
  const diversityScore = Math.min(uniqueTokens / Math.max(tokens.length, 1), 1);

  const score = 0.5 * lengthScore + 0.5 * diversityScore;
  return Math.max(0, Math.min(score, 1));
};

/**
 * Convenience helper to enrich provider outputs with agreement + judge scores.
 */
export const attachScores = async (
  originalPdf: Buffer,
  rawTexts: { providerId: string; text: string }[],
  llmModel: LlmModelId
): Promise<ProviderResult[]> => {
  const agreementScores = computeAgreementScores(rawTexts);

  const results: ProviderResult[] = [];
  for (const { providerId, text } of rawTexts) {
    const judgeScore = await judgeAgainstOriginalStub(
      originalPdf,
      text,
      llmModel
    );
    results.push({
      provider: providerId as ProviderResult["provider"],
      text,
      judgeScore,
      agreementScore: agreementScores[providerId] ?? 0,
    });
  }

  return results;
};


