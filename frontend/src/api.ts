export type OCRProviderId =
  | "geminiOcr"
  | "extendAi"
  | "chandra"
  | "landingAi"
  | "docling"
  | "azureDocIntelligence";

export type LlmModelId = "gemini-judge" | "gpt4o-judge" | "claude-judge";

export interface ProviderMeta {
  id: OCRProviderId;
  displayName: string;
}

export interface ProviderResult {
  provider: OCRProviderId;
  text: string;
  judgeScore: number;
  agreementScore: number;
}

export interface FileResult {
  fileName: string;
  providers: ProviderResult[];
  consensusText: string;
}

export interface OCRProcessResponse {
  results: FileResult[];
}

export const fetchProviders = async (): Promise<ProviderMeta[]> => {
  const res = await fetch("/api/providers");
  if (!res.ok) {
    throw new Error("Failed to fetch providers");
  }
  return res.json();
};

export const processFiles = async (
  files: File[],
  providerIds: OCRProviderId[],
  llmModel: LlmModelId
): Promise<OCRProcessResponse> => {
  const form = new FormData();
  files.forEach((file) => form.append("files", file));

  const params = new URLSearchParams();
  if (providerIds.length > 0) {
    params.set("providers", providerIds.join(","));
  }
  params.set("llm", llmModel);

  const res = await fetch(`/api/ocr/process?${params.toString()}`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Failed to process files");
  }

  return res.json();
};


