export function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```(?:json|html|markdown|md)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fenceMatch) {
    return fenceMatch[1].trim();
  }
  return trimmed;
}

function findBalancedJsonObject(input: string): string | null {
  const start = input.indexOf("{");
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = start; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return input.slice(start, i + 1);
      }
    }
  }

  return null;
}

export function extractJsonFromText<T>(raw: string): T {
  const cleaned = stripCodeFences(raw);
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const candidate = findBalancedJsonObject(cleaned);
    if (!candidate) {
      throw new Error("Модель вернула некорректный JSON-ответ.");
    }
    return JSON.parse(candidate) as T;
  }
}
