import "dotenv/config";
import express from "express";
import cors from "cors";
import multer from "multer";
import { ocrProviders } from "./ocr/providers";
import { attachScores, buildConsensusText } from "./ocr/judge";
import type { LlmModelId, OCRProcessResponse } from "./types";

const app = express();
const port = process.env.PORT || 4000;

app.use(cors());

const upload = multer({ storage: multer.memoryStorage() });

app.get("/api/providers", (_req, res) => {
  res.json(
    ocrProviders.map((p) => ({
      id: p.id,
      displayName: p.displayName,
    }))
  );
});

app.post(
  "/api/ocr/process",
  upload.array("files"),
  async (req, res): Promise<void> => {
    try {
      const files = req.files as Express.Multer.File[];
      if (!files || files.length === 0) {
        res.status(400).json({ error: "No files uploaded" });
        return;
      }

      // Optional query param to restrict which providers run
      const providerIdsParam = (req.query.providers as string | undefined) ?? "";
      const providerIds =
        providerIdsParam.length > 0
          ? providerIdsParam.split(",").map((id) => id.trim())
          : ocrProviders.map((p) => p.id);

      const activeProviders = ocrProviders.filter((p) =>
        providerIds.includes(p.id)
      );

      if (activeProviders.length === 0) {
        res.status(400).json({ error: "No valid OCR providers selected" });
        return;
      }

      // Optional LLM model selection for the judge
      const llmParam = (req.query.llm as string | undefined) ?? "gemini-judge";
      const allowedLlms: LlmModelId[] = [
        "gemini-judge",
        "gpt4o-judge",
        "claude-judge",
      ];
      const llmModel: LlmModelId = allowedLlms.includes(
        llmParam as LlmModelId
      )
        ? (llmParam as LlmModelId)
        : "gemini-judge";

      const results: OCRProcessResponse["results"] = [];

      for (const file of files) {
        const originalPdfBuffer = file.buffer;

        const rawTexts = await Promise.all(
          activeProviders.map(async (provider) => {
            const text = await provider.ocrPdf(originalPdfBuffer, file.originalname);
            return { providerId: provider.id, text };
          })
        );

        const providerResults = await attachScores(
          originalPdfBuffer,
          rawTexts,
          llmModel
        );
        const consensusText = buildConsensusText(
          providerResults.map((p) => p.text)
        );

        results.push({
          fileName: file.originalname,
          providers: providerResults,
          consensusText,
        });
      }

      const response: OCRProcessResponse = { results };
      res.json(response);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(err);
      const message =
        err instanceof Error ? err.message : "Internal server error";
      res.status(500).json({ error: message });
    }
  }
);

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`OCR backend listening on http://localhost:${port}`);
});


