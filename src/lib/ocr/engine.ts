import fs from "node:fs";
import path from "node:path";
import { createWorker } from "tesseract.js";
import { env } from "../env";
import { parseReceiptText, type ParsedReceiptFields } from "./parser";

export interface OcrExecutionResult {
  status: "completed" | "failed" | "skipped";
  rawText: string;
  confidence: number;
  parsed: ParsedReceiptFields;
  error?: string;
}

const EMPTY_PARSED: ParsedReceiptFields = {
  transactionRef: "",
  amount: null,
  upiId: "",
  dateText: "",
  statusHint: "unknown",
  candidates: { refs: [], amounts: [], upis: [] },
};

/**
 * Runs Tesseract.js OCR against an image buffer or absolute file path.
 * Uses local TESSDATA_DIR cache when available so it runs reliably offline.
 */
export async function runReceiptOcr(input: Buffer | string): Promise<OcrExecutionResult> {
  if (!env.ocrEnabled) {
    return {
      status: "skipped",
      rawText: "",
      confidence: 0,
      parsed: EMPTY_PARSED,
      error: "OCR disabled by OCR_ENABLED=false",
    };
  }

  const cachePath = env.tessdataDir;
  fs.mkdirSync(cachePath, { recursive: true });
  const localTrainedData = path.join(cachePath, "eng.traineddata");
  const hasLocalTrainedData =
    fs.existsSync(localTrainedData) || fs.existsSync(`${localTrainedData}.gz`);

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    worker = await createWorker("eng", 1, {
      cachePath,
      langPath: hasLocalTrainedData ? cachePath : undefined,
      gzip: !fs.existsSync(localTrainedData),
      logger: () => {
        // silence noisy progress logs in server output
      },
    });

    const { data } = await worker.recognize(input);
    const rawText = (data.text || "").trim();
    const confidence = Number.isFinite(data.confidence) ? data.confidence : 0;
    const parsed = parseReceiptText(rawText);

    return {
      status: "completed",
      rawText,
      confidence,
      parsed,
    };
  } catch (err) {
    return {
      status: "failed",
      rawText: "",
      confidence: 0,
      parsed: EMPTY_PARSED,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // ignore terminate error
      }
    }
  }
}
