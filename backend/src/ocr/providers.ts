import type { OCRProviderId } from "../types";
import { GoogleGenerativeAI } from "@google/generative-ai";
import axios from "axios";
import FormData from "form-data";

export interface OCRProvider {
  id: OCRProviderId;
  displayName: string;
  ocrPdf: (fileBuffer: Buffer, fileName: string) => Promise<string>;
}

/**
 * NOTE: These are stub implementations.
 * Replace the body of each `ocrPdf` with real calls to the corresponding OCR API
 * (e.g. Gemini, Extend.ai, AWS Textract, Azure Computer Vision, etc.).
 */

const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

// --- Gemini OCR implementation ---
const geminiApiKey = process.env.GEMINI_API_KEY;
const geminiClient = geminiApiKey
  ? new GoogleGenerativeAI(geminiApiKey)
  : null;

const runGeminiOcr: OCRProvider["ocrPdf"] = async (
  fileBuffer: Buffer,
  fileName: string
) => {
  if (!geminiClient) {
    throw new Error("GEMINI_API_KEY is not set on the backend");
  }

  const model = geminiClient.getGenerativeModel({
    model: "gemini-2.5-flash-lite",
  });

  // Gemini expects base64-encoded file content with MIME type
  const base64Data = fileBuffer.toString("base64");

  const result = await model.generateContent([
    {
      inlineData: {
        data: base64Data,
        mimeType: "application/pdf",
      },
    },
    {
      text: `You are an OCR engine. Extract all readable text from this PDF (${fileName}) and return it as plain UTF-8 text, preserving order as much as possible. Do not add commentary.`,
    },
  ]);

  const response = result.response;
  const text = response.text();
  return text;
};

// --- Landing AI ADE implementation ---
const landingAiApiKey = process.env.LANDINGAI_API_KEY;
const landingAiEndpoint =
  process.env.LANDINGAI_ENDPOINT ??
  "https://api.va.landing.ai/v1/ade/parse";
const landingAiModel = process.env.LANDINGAI_MODEL ?? "dpt-2-latest";

const runLandingAiOcr: OCRProvider["ocrPdf"] = async (
  fileBuffer: Buffer,
  fileName: string
) => {
  if (!landingAiApiKey) {
    throw new Error("LANDINGAI_API_KEY is not set on the backend");
  }

  const form = new FormData();
  form.append("document", fileBuffer, {
    filename: fileName,
    contentType: "application/pdf",
  });
  form.append("model", landingAiModel);

  const response = await axios.post(landingAiEndpoint, form, {
    headers: {
      Authorization: `Bearer ${landingAiApiKey}`,
      ...form.getHeaders(),
    },
  });

  const data = response.data as any;

  // Try a few common patterns; fall back to JSON.
  if (typeof data.text === "string") {
    return data.text;
  }

  if (Array.isArray(data.pages)) {
    return data.pages
      .map((p: any, idx: number) => {
        if (typeof p.text === "string") return p.text;
        if (typeof p.content === "string") return p.content;
        return `Page ${idx + 1}: ${JSON.stringify(p)}`;
      })
      .join("\n\n");
  }

  return JSON.stringify(data, null, 2);
};

// --- Stubs for other providers ---
const makeStub =
  (id: OCRProviderId, label: string): OCRProvider["ocrPdf"] =>
  async (_fileBuffer: Buffer, fileName: string) => {
    await delay(300 + Math.random() * 700);
    return `Mock OCR text from ${label} for ${fileName}.
Replace this stub with a real API call for provider "${label}".`;
  };

export const ocrProviders: OCRProvider[] = [
  {
    id: "geminiOcr",
    displayName: "GeminiOCR",
    ocrPdf: runGeminiOcr,
  },
  {
    id: "extendAi",
    displayName: "Extend.ai",
    ocrPdf: makeStub("extendAi", "Extend.ai"),
  },
  {
    id: "chandra",
    displayName: "Chandra",
    ocrPdf: makeStub("chandra", "Chandra"),
  },
  {
    id: "landingAi",
    displayName: "Landing AI ADE",
    ocrPdf: runLandingAiOcr,
  },
  {
    id: "docling",
    displayName: "Docling",
    ocrPdf: makeStub("docling", "Docling"),
  },
  {
    id: "azureDocIntelligence",
    displayName: "Azure Document Intelligence",
    ocrPdf: makeStub("azureDocIntelligence", "Azure Document Intelligence"),
  },
];

export const getProviderById = (id: OCRProviderId): OCRProvider => {
  const provider = ocrProviders.find((p) => p.id === id);
  if (!provider) {
    throw new Error(`Unknown OCR provider: ${id}`);
  }
  return provider;
};


