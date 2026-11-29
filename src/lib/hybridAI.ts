import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource,
  Schema,
} from "firebase/ai";
import app from "./firebase";
import type { IssueCategory } from "@/types/issue";

export { InferenceMode, InferenceSource };

export type ReportSeverity = "Low" | "Medium" | "High" | "Critical";
export type ReportPriority = "P1" | "P2" | "P3" | "P4";
export type HybridInferenceSource = "ON_DEVICE" | "IN_CLOUD";

export interface ReportInput {
  title?: string;
  description: string;
  category?: string;
  location?: string;
}

export interface ReportAnalysis {
  category: IssueCategory;
  severity: ReportSeverity;
  priority: ReportPriority;
  summary: string;
  recommendedAction: string;
}

export interface AnalyzeReportResult extends ReportAnalysis {
  inferenceSource: HybridInferenceSource;
}

const VALID_CATEGORIES: readonly IssueCategory[] = [
  "Infrastructure",
  "Safety",
  "Cleanliness",
  "Academics",
  "Hostel",
  "Other",
];

const VALID_SEVERITIES: readonly ReportSeverity[] = [
  "Low",
  "Medium",
  "High",
  "Critical",
];

const VALID_PRIORITIES: readonly ReportPriority[] = ["P1", "P2", "P3", "P4"];

const IN_CLOUD_MODEL = "gemini-3.8-flash";

const ai = getAI(app, { backend: new GoogleAIBackend() });

const cloudResponseSchema = Schema.object({
  properties: {
    category: Schema.enumString({
      enum: [...VALID_CATEGORIES],
      description: "Primary campus issue category.",
    }),
    severity: Schema.enumString({
      enum: [...VALID_SEVERITIES],
      description: "Impact and risk severity level.",
    }),
    priority: Schema.enumString({
      enum: [...VALID_PRIORITIES],
      description: "Triage priority from P1 (urgent) to P4 (low).",
    }),
    summary: Schema.string({
      description: "Concise 1-2 sentence neutral summary of the report.",
    }),
    recommendedAction: Schema.string({
      description: "Concrete next action for campus maintenance or admin staff.",
    }),
  },
});

const onDeviceResponseConstraint = {
  type: "object",
  properties: {
    category: {
      type: "string",
      enum: [...VALID_CATEGORIES],
    },
    severity: {
      type: "string",
      enum: [...VALID_SEVERITIES],
    },
    priority: {
      type: "string",
      enum: [...VALID_PRIORITIES],
    },
    summary: { type: "string" },
    recommendedAction: { type: "string" },
  },
  required: [
    "category",
    "severity",
    "priority",
    "summary",
    "recommendedAction",
  ],
  additionalProperties: false,
};

function formatReportPrompt(report: string | ReportInput): string {
  const reportText =
    typeof report === "string"
      ? report.trim()
      : [
          report.title ? `Title: ${report.title.trim()}` : null,
          `Description: ${report.description.trim()}`,
          report.category ? `Reporter-selected category: ${report.category}` : null,
          report.location ? `Location: ${report.location}` : null,
        ]
          .filter(Boolean)
          .join("\n");

  return [
    "You are a campus civic issue triage assistant for CivicLens.",
    "Analyze the following issue report and respond with ONLY a valid JSON object matching this exact schema:",
    "{",
    '  "category": "Infrastructure" | "Safety" | "Cleanliness" | "Academics" | "Hostel" | "Other",',
    '  "severity": "Low" | "Medium" | "High" | "Critical",',
    '  "priority": "P1" | "P2" | "P3" | "P4",',
    '  "summary": "concise 1-2 sentence summary of the issue",',
    '  "recommendedAction": "specific next action for campus operations or safety team"',
    "}",
    "",
    "Priority guide: P1 = immediate safety/critical outage, P2 = high-impact disruption, P3 = standard maintenance, P4 = minor/cosmetic.",
    "Do not include markdown code fences, explanations, or extra keys.",
    "",
    "Report:",
    reportText,
  ].join("\n");
}

function normalizeEnumValue<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fieldName: string
): T {
  if (typeof value !== "string") {
    throw new Error(`Invalid "${fieldName}" in AI JSON response: expected string.`);
  }
  const match = allowed.find(
    (item) => item.toLowerCase() === value.trim().toLowerCase()
  );
  if (!match) {
    throw new Error(
      `Invalid "${fieldName}" value "${value}". Expected one of: ${allowed.join(", ")}.`
    );
  }
  return match;
}

function parseStrictAnalysis(rawText: string): ReportAnalysis {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned) as Record<string, unknown>;
  } catch (err) {
    throw new Error(
      `Model returned non-JSON output: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Model response JSON must be an object.");
  }

  const summary =
    typeof parsed.summary === "string" ? parsed.summary.trim() : "";
  const recommendedAction =
    typeof parsed.recommendedAction === "string"
      ? parsed.recommendedAction.trim()
      : "";

  if (!summary) {
    throw new Error('Missing or empty "summary" in AI JSON response.');
  }
  if (!recommendedAction) {
    throw new Error('Missing or empty "recommendedAction" in AI JSON response.');
  }

  return {
    category: normalizeEnumValue(parsed.category, VALID_CATEGORIES, "category"),
    severity: normalizeEnumValue(parsed.severity, VALID_SEVERITIES, "severity"),
    priority: normalizeEnumValue(parsed.priority, VALID_PRIORITIES, "priority"),
    summary,
    recommendedAction,
  };
}

/**
 * Checks whether Chrome's on-device LanguageModel Prompt API is available in this browser.
 */
export async function getOnDeviceAvailability(): Promise<string> {
  if (typeof window === "undefined") {
    return "unavailable";
  }

  const languageModel = (
    window as unknown as {
      LanguageModel?: {
        availability?: (options?: unknown) => Promise<string>;
      };
    }
  ).LanguageModel;

  if (!languageModel || typeof languageModel.availability !== "function") {
    return "unsupported";
  }

  try {
    return await languageModel.availability({
      expectedInputs: [{ type: "text", languages: ["en"] }],
      expectedOutputs: [{ type: "text", languages: ["en"] }],
    });
  } catch {
    return "unavailable";
  }
}

/**
 * Analyzes a civic/campus issue report using Firebase AI Logic hybrid inference.
 * Defaults to `InferenceMode.PREFER_ON_DEVICE` and falls back to cloud Gemini when needed.
 */
export async function analyzeReport(
  report: string | ReportInput,
  mode: InferenceMode = InferenceMode.PREFER_ON_DEVICE
): Promise<AnalyzeReportResult> {
  const prompt = formatReportPrompt(report);

  const model = getGenerativeModel(ai, {
    mode,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: "text", languages: ["en"] }],
        expectedOutputs: [{ type: "text", languages: ["en"] }],
      },
      promptOptions: {
        responseConstraint: onDeviceResponseConstraint,
      },
    },
    inCloudParams: {
      model: IN_CLOUD_MODEL,
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: cloudResponseSchema,
      },
    },
  });

  const result = await model.generateContent(prompt);
  const rawText = result.response.text();
  const analysis = parseStrictAnalysis(rawText);

  const inferenceSource: HybridInferenceSource =
    result.response.inferenceSource === InferenceSource.ON_DEVICE
      ? "ON_DEVICE"
      : "IN_CLOUD";

  return {
    ...analysis,
    inferenceSource,
  };
}
