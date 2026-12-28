/**
 * Stage B Resume Parser adapter.
 *
 * Always returns `confirmed: false` so recruiters/candidates review and confirm
 * extracted fields ("AI-extracted — confirm") before treating them as verified.
 * Uses an OpenAI-compatible JSON endpoint when `LLM_API_KEY` is configured, and
 * falls back cleanly to a deterministic offline heuristic extractor otherwise.
 */

export interface ExtractedResumeFields {
  summary: string;
  skills: string[];
  languages: string[];
  certifications: string[];
  expMonths: number | null;
  confirmed: false;
  parserSource: "llm" | "heuristic";
}

const KNOWN_SKILLS = [
  "ICU Care",
  "Ventilator",
  "Emergency Care",
  "Trauma",
  "Cardiology",
  "BLS",
  "ACLS",
  "PALS",
  "Java",
  "Spring Boot",
  "Microservices",
  "PostgreSQL",
  "Docker",
  "Kubernetes",
  "SQL",
  "Python",
  "Power BI",
  "Tableau",
  "Excel",
  "Hospitality",
  "Front Office",
  "Guest Relations",
  "Code 95",
  "EU Routes",
  "Heavy Vehicle",
];

const KNOWN_LANGUAGES = [
  "English",
  "German",
  "Hindi",
  "Malayalam",
  "Tamil",
  "Kannada",
  "Telugu",
  "Marathi",
  "Polish",
  "French",
];

const KNOWN_CERTS = [
  "GNM",
  "B.Sc Nursing",
  "Goethe B2",
  "Goethe B1",
  "telc B1",
  "telc B2",
  "ACLS",
  "BLS",
  "PALS",
  "Code 95",
  "AWS",
];

function uniqueTrimmed(values: unknown, max = 12): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    if (typeof raw !== "string") continue;
    const clean = raw.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Normalizes untrusted JSON from an LLM into a safe, predictable shape.
 * Always forces `confirmed: false`.
 */
export function normalizeParsedResume(
  raw: Record<string, unknown>,
  source: "llm" | "heuristic" = "llm",
): ExtractedResumeFields {
  const summary =
    typeof raw.summary === "string"
      ? raw.summary.trim().slice(0, 600)
      : "Extracted profile awaiting manual review.";

  const expRaw = Number(raw.expMonths);
  const expMonths =
    Number.isFinite(expRaw) && expRaw >= 0 && expRaw <= 600
      ? Math.round(expRaw)
      : null;

  return {
    summary: summary || "Extracted profile awaiting manual review.",
    skills: uniqueTrimmed(raw.skills, 12),
    languages: uniqueTrimmed(raw.languages, 8),
    certifications: uniqueTrimmed(raw.certifications, 8),
    expMonths,
    confirmed: false,
    parserSource: source,
  };
}

/**
 * Deterministic offline fallback extractor (zero API cost / works in tests).
 */
export function parseResumeHeuristic(rawText: string): ExtractedResumeFields {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  const skills = KNOWN_SKILLS.filter((s) => lower.includes(s.toLowerCase()));
  const languages = KNOWN_LANGUAGES.filter((l) =>
    lower.includes(l.toLowerCase()),
  );
  const certifications = KNOWN_CERTS.filter((c) =>
    lower.includes(c.toLowerCase()),
  );

  const yearsMatch = text.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)/i);
  const expMonths = yearsMatch
    ? Math.min(600, Math.round(Number(yearsMatch[1]) * 12))
    : null;

  const firstSentence = text
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .find((line) => line.length >= 25);

  return normalizeParsedResume(
    {
      summary:
        firstSentence?.slice(0, 320) ??
        "Resume uploaded — review and confirm extracted details.",
      skills,
      languages,
      certifications,
      expMonths,
    },
    "heuristic",
  );
}

/**
 * Uses an OpenAI-compatible JSON completion API when `LLM_API_KEY` is configured;
 * safely falls back to `parseResumeHeuristic()` otherwise or if the call fails.
 */
export async function parseResumeText(
  rawText: string,
  env: Record<string, string | undefined> = process.env,
): Promise<ExtractedResumeFields> {
  const apiKey = env.LLM_API_KEY?.trim();
  if (!apiKey || rawText.trim().length < 20) {
    return parseResumeHeuristic(rawText);
  }

  const endpoint =
    env.LLM_API_URL?.trim() || "https://api.openai.com/v1/chat/completions";
  const model = env.LLM_MODEL?.trim() || "gpt-4o-mini";

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'Extract structured recruitment fields as JSON with keys: summary (string, <= 300 chars), skills (string[]), languages (string[]), certifications (string[]), expMonths (number|null). Do not invent facts.',
          },
          {
            role: "user",
            content: rawText.slice(0, 12000),
          },
        ],
      }),
    });

    if (!response.ok) {
      return parseResumeHeuristic(rawText);
    }

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      return parseResumeHeuristic(rawText);
    }

    const parsed = JSON.parse(content) as Record<string, unknown>;
    return normalizeParsedResume(parsed, "llm");
  } catch {
    return parseResumeHeuristic(rawText);
  }
}
