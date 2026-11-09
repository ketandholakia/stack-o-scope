import {
  MAX_IMPORT_BYTES,
  MAX_RULE_BYTES,
  MAX_IMPORT_JSON_DEPTH,
  DetectionRuleSchema,
  RuleImportSchema,
  type DetectionRule,
  type RuleImport,
} from './contracts.js';

const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

/**
 * UTF-8 byte length without TextEncoder (the shared package has no DOM lib). Mirrors
 * TextEncoder semantics: lone surrogates encode as U+FFFD (3 bytes).
 */
export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index++;
      } else {
        bytes += 3;
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      bytes += 3;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export type RuleImportFailureCode =
  | 'TOO_LARGE'
  | 'INVALID_JSON'
  | 'DANGEROUS_KEY'
  | 'TOO_DEEP'
  | 'SCHEMA_INVALID';

export type RuleImportParseResult =
  | { ok: true; parsed: RuleImport }
  | { ok: false; code: RuleImportFailureCode; message: string };

/**
 * Bounded JSON reader for rule imports. Enforces byte size, then JSON syntax, then a
 * recursive dangerous-key/depth scan on the parsed value — all BEFORE any application
 * object is built — and finally the strict schema. Messages are fixed and safe; input
 * content is never echoed back.
 */
export function parseRuleImportEnvelope(text: string): RuleImportParseResult {
  if (utf8ByteLength(text) > MAX_IMPORT_BYTES) {
    return { ok: false, code: 'TOO_LARGE', message: 'Import exceeds 256KiB.' };
  }
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    return { ok: false, code: 'INVALID_JSON', message: 'Import is not valid JSON.' };
  }
  const scan = scanValue(value, 0);
  if (scan !== undefined) return scan;
  const parsed = RuleImportSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, code: 'SCHEMA_INVALID', message: 'Import failed schema validation.' };
  }
  const oversized = parsed.data.rules.find((rule) => ruleByteSize(rule) > MAX_RULE_BYTES);
  if (oversized) {
    return { ok: false, code: 'TOO_LARGE', message: 'A single rule exceeds 8KiB.' };
  }
  return { ok: true, parsed: parsed.data };
}

/** Returns a failure result when a dangerous key or depth violation is found; else undefined. */
function scanValue(value: unknown, depth: number): RuleImportParseResult | undefined {
  if (depth > MAX_IMPORT_JSON_DEPTH) {
    return { ok: false, code: 'TOO_DEEP', message: 'Import nesting exceeds the depth limit.' };
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = scanValue(entry, depth + 1);
      if (found) return found;
    }
    return undefined;
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(key)) {
        return {
          ok: false,
          code: 'DANGEROUS_KEY',
          message: 'Import contains a forbidden key at every-nesting-level check.',
        };
      }
      const found = scanValue(entry, depth + 1);
      if (found) return found;
    }
  }
  return undefined;
}

/** Byte size of a single serialized rule. */
export function ruleByteSize(rule: DetectionRule): number {
  return utf8ByteLength(JSON.stringify(rule));
}

export type ImportCollisionKind = 'builtin-rule-id' | 'technology-mismatch' | 'duplicate-id';

export interface ImportCollision {
  ruleId: string;
  kind: ImportCollisionKind;
}

/**
 * Collision warnings per docs/DETECTION_RULES.md: built-in rule IDs can never be
 * overwritten, technology metadata must stay consistent across the merged registry, and
 * duplicates inside one envelope are refused.
 */
export function detectImportCollisions(
  imported: readonly DetectionRule[],
  bundledRules: readonly DetectionRule[],
): ImportCollision[] {
  const collisions: ImportCollision[] = [];
  const bundledById = new Map(bundledRules.map((rule) => [rule.id, rule]));
  const bundledTechnology = new Map(
    bundledRules.map((rule) => [rule.technology.id, rule.technology]),
  );
  const seen = new Set<string>();
  for (const rule of imported) {
    if (bundledById.has(rule.id)) collisions.push({ ruleId: rule.id, kind: 'builtin-rule-id' });
    if (seen.has(rule.id)) collisions.push({ ruleId: rule.id, kind: 'duplicate-id' });
    seen.add(rule.id);
    const known = bundledTechnology.get(rule.technology.id);
    if (
      known &&
      (known.name !== rule.technology.name || known.category !== rule.technology.category)
    ) {
      collisions.push({ ruleId: rule.id, kind: 'technology-mismatch' });
    }
  }
  return collisions;
}

/** Bundled rules plus ENABLED custom rules only; disabled staged rules never reach matching. */
export function mergedDetectionRules(
  bundledRules: readonly DetectionRule[],
  customRows: ReadonlyArray<{ rule: DetectionRule; enabled: boolean }>,
): DetectionRule[] {
  const valid = customRows
    .filter((row) => row.enabled)
    .map((row) => DetectionRuleSchema.safeParse(row.rule))
    .filter((parsed) => parsed.success)
    .map((parsed) => parsed.data);
  return [...bundledRules, ...valid];
}
