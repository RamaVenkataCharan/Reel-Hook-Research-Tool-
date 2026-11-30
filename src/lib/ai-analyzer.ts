import {
  DELIVERY_PACINGS,
  HOOK_TYPES,
  type AnalysisEngine,
  type DeliveryPacing,
  type HookAnalysisMetadata,
  type HookLanguage,
  type HookScript,
  type HookType,
} from "./types";

const HINGLISH_MARKERS = [
  "kya",
  "kaise",
  "kyun",
  "kyunki",
  "nahi",
  "mat",
  "sirf",
  "rupaye",
  "aapka",
  "aapki",
  "aapko",
  "mein",
  "subah",
  "raat",
  "dekho",
  "band karo",
  "karo",
  "hota hai",
  "peene",
  "khaane",
  "galti",
  "bina",
  "agar",
  "din",
  "pet",
  "paani",
  "dahi",
  "chaas",
  "bhai",
  "yaar",
  "sahi",
  "galat",
  "paisa",
  "lagta",
  "kiya",
  "aur",
  "aaya",
  "toh",
  "bhi",
  "humne",
  "apna",
  "apne",
  "pehle",
  "baad",
  "kam",
  "zyada",
  "sabse",
  "kuch",
  "raha",
  "rahi",
  "wala",
  "wali",
  "karna",
  "karein",
  "lekin",
  "phir",
  "jaise",
  "abhi",
  "yeh",
  "woh",
];

export function detectLanguageAndScript(text: string): {
  language: HookLanguage;
  script: HookScript;
} {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasLatin = /[a-zA-Z]/.test(text);
  const lower = text.toLowerCase();

  let hinglishHits = 0;
  for (const marker of HINGLISH_MARKERS) {
    if (new RegExp(`\\b${marker}\\b`, "i").test(lower)) {
      hinglishHits += 1;
    }
  }

  if (hasDevanagari && hasLatin) {
    return { language: "hinglish", script: "mixed" };
  }
  if (hasDevanagari) {
    return { language: "hi", script: "devanagari" };
  }
  if (hinglishHits >= 2) {
    return { language: "hinglish", script: "latin" };
  }
  return { language: "en", script: "latin" };
}

export function classifyHookHeuristic(text: string): {
  hookType: HookType;
  deliveryPacing: DeliveryPacing;
  whyItWorks: string;
} {
  const lower = text.toLowerCase();

  if (
    /\b(result|days?|din|tested|audited|tracked|score|before|after|se\s+\d|fixed|dropped|grew)\b/i.test(
      lower
    ) &&
    /\d/.test(lower)
  ) {
    return {
      hookType: "Result / Proof First",
      deliveryPacing: "fast-cut",
      whyItWorks:
        "Leads with concrete numbers or timeline proof in the opening 3 seconds, reducing skepticism.",
    };
  }

  if (
    /\b(stop|never|mistake|galti|band karo|mat karo|wrong|galat|ruining|killing|avoid)\b/i.test(
      lower
    )
  ) {
    return {
      hookType: "Mistake / Warning",
      deliveryPacing: "fast-cut",
      whyItWorks:
        "Loss-aversion framing stops passive scrollers who worry they are making this mistake daily.",
    };
  }

  if (
    /\b(scam|myth|lie|actually|galat nahi|culprit nahi|unpopular|nobody tells|expensive paani|nobody talks)\b/i.test(
      lower
    )
  ) {
    return {
      hookType: "Contrarian Claim",
      deliveryPacing: "talking-head",
      whyItWorks:
        "Challenges conventional wisdom immediately, creating cognitive dissonance that pulls viewers past 3s.",
    };
  }

  if (
    /\b(\d+\s+(ways?|tips?|steps?|habits?|signs?|tarike|cheezein|mistakes?|secrets?))\b/i.test(
      lower
    )
  ) {
    return {
      hookType: "Numbered List / Framework",
      deliveryPacing: "b-roll-vo",
      whyItWorks:
        "Gives a bounded, predictable structure so viewers know the exact payoff length.",
    };
  }

  if (
    /\b(bloating|acidity|tired|slump|struggling|pain|stomach|pet|weight|churn|stuck|problem)\b/i.test(
      lower
    )
  ) {
    return {
      hookType: "Pain Point Callout",
      deliveryPacing: "talking-head",
      whyItWorks:
        "Names a specific, acute pain point in the audience's own language within the first beat.",
    };
  }

  if (/\b(secret|trick|hidden|why|kaise|what happens|how\s+\w+\s+built)\b/i.test(lower)) {
    return {
      hookType: "Curiosity Gap",
      deliveryPacing: "b-roll-vo",
      whyItWorks:
        "Opens an information loop that can only be closed by watching past the first 3 seconds.",
    };
  }

  if (text.trim().endsWith("?") || /^(kya|do you|are you|have you|did you)\b/i.test(lower)) {
    return {
      hookType: "Direct Question",
      deliveryPacing: "talking-head",
      whyItWorks:
        "Opens with a direct audience question; test against a sharper statement hook to monitor 3s skip rate.",
    };
  }

  return {
    hookType: "Pattern Interrupt",
    deliveryPacing: "fast-cut",
    whyItWorks:
      "Combines an unexpected visual or conversational opener to break feed scroll momentum.",
  };
}

function buildKeywords(text: string): string[] {
  const stop = new Set([
    "this",
    "that",
    "with",
    "from",
    "your",
    "have",
    "what",
    "when",
    "about",
    "into",
    "only",
    "karo",
    "mein",
    "hai",
    "hain",
    "aapka",
    "yeh",
    "aur",
    "the",
    "and",
    "for",
  ]);
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w));
  return Array.from(new Set(words)).slice(0, 6);
}

function buildAdaptationTemplates(params: {
  niche: string;
  hookText: string;
  hookType: HookType;
}): HookAnalysisMetadata["adaptationTemplates"] {
  const { niche, hookText } = params;
  const shortTopic = hookText.slice(0, 56).replace(/\s+\S*$/, "");
  return [
    {
      language: "hinglish",
      hookLine: `7 din mein ${niche} ka real test — "${shortTopic}..." ka result khud dekho.`,
      onScreenText: "REAL 7-DAY TEST LOG",
      firstFrameCue: "Hold physical prop or handwritten scorecard close to camera at 0.2s",
    },
    {
      language: "en",
      hookLine: `Stop guessing on ${niche}: here is the exact 3-second shift that outperformed our baseline.`,
      onScreenText: "STOP MAKING THIS MISTAKE",
      firstFrameCue: "Contrast cut between common mistake and proven setup in first 0.5s",
    },
  ];
}

export interface AnalyzeHookInput {
  transcript?: string;
  ocrText?: string;
  caption?: string;
  userNotes?: string;
  filename?: string;
  workspaceNiche: string;
  preferredLanguage?: string;
  audioBuffer5s?: Buffer | null;
  firstFramePngBuffer?: Buffer | null;
  frameMetrics?: {
    width?: number | null;
    height?: number | null;
    durationSec?: number | null;
    hasAudioStream?: boolean;
    framesExtracted?: number;
    ocrConfidence?: number;
  };
  openaiApiKey?: string;
  geminiApiKey?: string;
}

export interface AnalyzedHookResult {
  hookText: string;
  transcript: string;
  ocrText: string;
  firstFrameDescription: string;
  hookType: HookType;
  language: HookLanguage;
  script: HookScript;
  deliveryPacing: DeliveryPacing;
  visualTrigger: string;
  hookScore: number;
  analysisEngine: AnalysisEngine;
  analysisJson: HookAnalysisMetadata;
  estimatedCostUsd: number;
  tags: string[];
}

async function transcribeWithOpenAI(
  audioBuffer: Buffer,
  apiKey: string
): Promise<string> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(audioBuffer)], { type: "audio/wav" });
  form.append("file", blob, "hook_5s.wav");
  form.append("model", "gpt-4o-mini-transcribe");
  form.append(
    "prompt",
    "Transcribe verbatim in the original language, preserving Hinglish, Hindi Devanagari, and English."
  );

  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });

  if (!res.ok) {
    throw new Error(`OpenAI transcription failed (${res.status})`);
  }
  const data = (await res.json()) as { text?: string };
  return data.text?.trim() ?? "";
}

async function classifyWithOpenAI(params: {
  apiKey: string;
  transcript: string;
  ocrText: string;
  caption: string;
  workspaceNiche: string;
  firstFramePngBuffer?: Buffer | null;
}): Promise<Partial<AnalyzedHookResult> | null> {
  const { apiKey, transcript, ocrText, caption, workspaceNiche, firstFramePngBuffer } =
    params;

  const userContent: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [
    {
      type: "text",
      text: `Analyze this Instagram Reel's first 1-5 seconds for an agency serving the "${workspaceNiche}" niche.
Return ONLY valid JSON with fields:
- hookText (string: punchy opening 1-3s hook)
- firstFrameDescription (string: concise description of visual frame, framing, subject, text placement)
- hookType (one of: ${HOOK_TYPES.join(", ")})
- language (one of: en, hinglish, hi, multi)
- script (one of: latin, devanagari, mixed)
- deliveryPacing (one of: ${DELIVERY_PACINGS.join(", ")})
- visualTrigger (string)
- hookScore (integer 0-100)
- subScores ({ clarity, curiosity, specificity, visualAlignment } integers 0-100)
- whyItWorks (string)
- extractedKeywords (string[])
- adaptationTemplates (array of 2 objects with { language: "en"|"hinglish"|"hi", hookLine, onScreenText, firstFrameCue })

Transcript (0-5s): ${transcript || "(none)"}
OCR On-Screen Text: ${ocrText || "(none)"}
Caption: ${caption || "(none)"}`,
    },
  ];

  if (firstFramePngBuffer && firstFramePngBuffer.length > 0) {
    userContent.push({
      type: "image_url",
      image_url: {
        url: `data:image/png;base64,${firstFramePngBuffer.toString("base64")}`,
      },
    });
  }

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are an expert short-form video strategist fluent in English, Hindi, and Hinglish.",
        },
        { role: "user", content: userContent },
      ],
    }),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = data.choices?.[0]?.message?.content;
  if (!raw) return null;
  return JSON.parse(raw) as Partial<AnalyzedHookResult>;
}

async function analyzeWithGemini(params: {
  apiKey: string;
  transcript: string;
  ocrText: string;
  caption: string;
  workspaceNiche: string;
  audioBuffer5s?: Buffer | null;
  firstFramePngBuffer?: Buffer | null;
}): Promise<Partial<AnalyzedHookResult> | null> {
  const {
    apiKey,
    transcript,
    ocrText,
    caption,
    workspaceNiche,
    audioBuffer5s,
    firstFramePngBuffer,
  } = params;

  const parts: Array<Record<string, unknown>> = [
    {
      text: `You are analyzing the first 1-5 seconds of an Instagram Reel for the "${workspaceNiche}" niche.
Transcribe any spoken audio (preserving Hinglish, Hindi Devanagari, and English), read any on-screen text, describe the first frame visually, and return ONLY JSON with:
hookText, transcript, ocrText, firstFrameDescription, hookType (one of: ${HOOK_TYPES.join(
        ", "
      )}), language (en|hinglish|hi|multi), script (latin|devanagari|mixed), deliveryPacing (${DELIVERY_PACINGS.join(
        "|"
      )}), visualTrigger, hookScore (0-100), subScores ({clarity,curiosity,specificity,visualAlignment}), whyItWorks, extractedKeywords, adaptationTemplates (2 items: hinglish + en).

Existing OCR hint: ${ocrText || "(none)"}
Existing transcript hint: ${transcript || "(none)"}
Caption: ${caption || "(none)"}`,
    },
  ];

  if (audioBuffer5s && audioBuffer5s.length > 0) {
    parts.push({
      inlineData: {
        mimeType: "audio/wav",
        data: audioBuffer5s.toString("base64"),
      },
    });
  }

  if (firstFramePngBuffer && firstFramePngBuffer.length > 0) {
    parts.push({
      inlineData: {
        mimeType: "image/png",
        data: firstFramePngBuffer.toString("base64"),
      },
    });
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    }
  );

  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) return null;
  return JSON.parse(raw) as Partial<AnalyzedHookResult>;
}

export async function analyzeHookContent(
  input: AnalyzeHookInput
): Promise<AnalyzedHookResult> {
  const openaiKey = input.openaiApiKey?.trim() || process.env.OPENAI_API_KEY?.trim();
  const geminiKey = input.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();

  let transcript = input.transcript?.trim() || "";
  const ocrText = input.ocrText?.trim() || "";
  const caption = input.caption?.trim() || "";
  const userNotes = input.userNotes?.trim() || "";
  let engine: AnalysisEngine =
    input.audioBuffer5s || input.firstFramePngBuffer
      ? "local_ffmpeg_tesseract"
      : "manual_entry";

  let asrCost = 0;
  const ocrCost = ocrText ? 0.00045 : 0; // Local Tesseract is $0; Cloud OCR estimate ~0.00045 for 3 frames
  let llmCost = 0;

  let aiStructured: Partial<AnalyzedHookResult> | null = null;

  if (openaiKey) {
    try {
      if (input.audioBuffer5s && input.audioBuffer5s.length > 0 && !transcript) {
        transcript = await transcribeWithOpenAI(input.audioBuffer5s, openaiKey);
        asrCost = 0.00025; // ~5s at $0.003/min per PDF Section 7
      }
      aiStructured = await classifyWithOpenAI({
        apiKey: openaiKey,
        transcript,
        ocrText,
        caption: caption || userNotes,
        workspaceNiche: input.workspaceNiche,
        firstFramePngBuffer: input.firstFramePngBuffer,
      });
      if (aiStructured) {
        engine = "openai_gpt4o";
        llmCost = 0.0014;
      }
    } catch {
      aiStructured = null;
    }
  } else if (geminiKey) {
    try {
      aiStructured = await analyzeWithGemini({
        apiKey: geminiKey,
        transcript,
        ocrText,
        caption: caption || userNotes,
        workspaceNiche: input.workspaceNiche,
        audioBuffer5s: input.audioBuffer5s,
        firstFramePngBuffer: input.firstFramePngBuffer,
      });
      if (aiStructured) {
        engine = "gemini_flash";
        asrCost = input.audioBuffer5s ? 0.0002 : 0;
        llmCost = 0.0012;
        if (aiStructured.transcript && !transcript) {
          transcript = aiStructured.transcript;
        }
      }
    } catch {
      aiStructured = null;
    }
  }

  const combinedText = [transcript, ocrText, caption, userNotes]
    .filter(Boolean)
    .join(" ")
    .trim();

  const fallbackHookText =
    transcript ||
    ocrText ||
    caption.split(/[.!?\n]/)[0]?.trim() ||
    userNotes ||
    (input.filename
      ? `Uploaded Reel (${input.filename.replace(/\.[^.]+$/, "")}) — add spoken hook transcript or configure ASR key`
      : "Metadata-only Reel entry");

  const { language: detectedLang, script: detectedScript } =
    detectLanguageAndScript(combinedText || fallbackHookText);

  const heuristic = classifyHookHeuristic(combinedText || fallbackHookText);

  const validHookType = HOOK_TYPES.includes(aiStructured?.hookType as HookType)
    ? (aiStructured?.hookType as HookType)
    : heuristic.hookType;

  const validPacing = DELIVERY_PACINGS.includes(
    aiStructured?.deliveryPacing as DeliveryPacing
  )
    ? (aiStructured?.deliveryPacing as DeliveryPacing)
    : heuristic.deliveryPacing;

  const hookText = aiStructured?.hookText?.trim() || fallbackHookText;

  const lengthBonus = hookText.length >= 25 && hookText.length <= 140 ? 8 : 3;
  const ocrBonus = ocrText.length > 0 ? 7 : 0;
  const digitBonus = /\d/.test(hookText) ? 6 : 0;
  const audioBonus = input.frameMetrics?.hasAudioStream ? 4 : 0;
  const heuristicScore = Math.min(96, 65 + lengthBonus + ocrBonus + digitBonus + audioBonus);

  const hookScore =
    typeof aiStructured?.hookScore === "number" &&
    aiStructured.hookScore >= 0 &&
    aiStructured.hookScore <= 100
      ? Math.round(aiStructured.hookScore)
      : heuristicScore;

  const rawAiMeta = (aiStructured as unknown as {
    subScores?: HookAnalysisMetadata["subScores"];
    whyItWorks?: string;
    extractedKeywords?: string[];
    adaptationTemplates?: HookAnalysisMetadata["adaptationTemplates"];
  }) || {};

  const subScores = rawAiMeta.subScores ?? {
    clarity: Math.min(96, hookScore + 2),
    curiosity: Math.max(55, hookScore - 3),
    specificity: /\d/.test(hookText) ? Math.min(97, hookScore + 4) : Math.max(58, hookScore - 6),
    visualAlignment: ocrText ? 86 : 72,
  };

  const dims =
    input.frameMetrics?.width && input.frameMetrics?.height
      ? `${input.frameMetrics.width}x${input.frameMetrics.height}`
      : null;

  const firstFrameDescription =
    aiStructured?.firstFrameDescription?.trim() ||
    (input.frameMetrics?.framesExtracted
      ? `Extracted ${input.frameMetrics.framesExtracted} keyframes (${dims ?? "vertical frame"}) in temporary sandbox; ${
          ocrText
            ? `detected on-screen overlay "${ocrText.slice(0, 80)}".`
            : "no legible static OCR overlay detected in opening frame."
        }`
      : "Derived from caption & manual hook metadata (video bytes not stored).");

  const visualTrigger =
    aiStructured?.visualTrigger?.trim() ||
    (ocrText
      ? `On-screen text hook "${ocrText.slice(0, 48)}" appears in 0-1.8s window`
      : "Opening audio/caption hook without extracted overlay");

  const totalCost = Number((asrCost + (engine === "local_ffmpeg_tesseract" ? 0 : ocrCost) + llmCost).toFixed(5));

  const analysisJson: HookAnalysisMetadata = {
    subScores,
    whyItWorks: rawAiMeta.whyItWorks?.trim() || heuristic.whyItWorks,
    extractedKeywords:
      rawAiMeta.extractedKeywords && rawAiMeta.extractedKeywords.length > 0
        ? rawAiMeta.extractedKeywords
        : buildKeywords(combinedText || hookText),
    adaptationTemplates:
      rawAiMeta.adaptationTemplates && rawAiMeta.adaptationTemplates.length > 0
        ? rawAiMeta.adaptationTemplates
        : buildAdaptationTemplates({
            niche: input.workspaceNiche,
            hookText,
            hookType: validHookType,
          }),
    frameMetrics: input.frameMetrics
      ? {
          width: input.frameMetrics.width ?? undefined,
          height: input.frameMetrics.height ?? undefined,
          durationSec: input.frameMetrics.durationSec ?? undefined,
          hasAudioStream: input.frameMetrics.hasAudioStream,
          framesExtracted: input.frameMetrics.framesExtracted,
          ocrConfidence: input.frameMetrics.ocrConfidence,
        }
      : undefined,
    costBreakdownUsd: {
      asr: asrCost,
      ocr: engine === "local_ffmpeg_tesseract" ? 0 : ocrCost,
      llm: llmCost,
      total: totalCost,
    },
  };

  return {
    hookText,
    transcript,
    ocrText: aiStructured?.ocrText?.trim() || ocrText,
    firstFrameDescription,
    hookType: validHookType,
    language: (aiStructured?.language as HookLanguage) || detectedLang,
    script: (aiStructured?.script as HookScript) || detectedScript,
    deliveryPacing: validPacing,
    visualTrigger,
    hookScore,
    analysisEngine: engine,
    analysisJson,
    estimatedCostUsd: totalCost,
    tags: Array.from(
      new Set([
        validHookType.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        (aiStructured?.language as string) || detectedLang,
      ])
    ),
  };
}
