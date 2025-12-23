export type OCRProviderId =
  | "geminiOcr"
  | "extendAi"
  | "chandra"
  | "landingAi"
  | "docling"
  | "azureDocIntelligence";

// LLM model used as the "judge" to score OCR quality
export type LlmModelId = "gemini-judge" | "gpt4o-judge" | "claude-judge";

export interface ProviderResult {
  provider: OCRProviderId;
  text: string;
  judgeScore: number; // 0-1, model-based judge vs original
  agreementScore: number; // 0-1, agreement vs other providers
}

export interface FileResult {
  fileName: string;
  providers: ProviderResult[];
  consensusText: string;
}

export interface OCRProcessResponse {
  results: FileResult[];
}


