import { expect, test } from 'vitest';
import type { DetectionRule } from '../src/index.js';
import {
  MAX_IMPORT_BYTES,
  detectImportCollisions,
  mergedDetectionRules,
  parseRuleImportEnvelope,
  ruleByteSize,
  utf8ByteLength,
} from '../src/index.js';

function rule(overrides: Partial<DetectionRule> = {}): DetectionRule {
  return {
    schemaVersion: 1,
    id: 'custom-rule-a',
    revision: 1,
    enabled: true,
    technology: { id: 'custom-tech', name: 'Custom Tech', category: 'javascript' },
    require: 'all',
    conditions: [
      {
        id: 'cond-a',
        source: 'meta',
        key: 'generator',
        operator: 'equals',
        value: 'custom-tech',
        caseSensitive: false,
        strength: 'specific',
        weight: 60,
      },
    ],
    exclude: [],
    conflictsWith: [],
    ...overrides,
  };
}

function envelope(...rules: DetectionRule[]): string {
  return JSON.stringify({ schemaVersion: 1, rules });
}

test('utf8ByteLength matches TextEncoder semantics including astral and lone surrogates', () => {
  expect(utf8ByteLength('')).toBe(0);
  expect(utf8ByteLength('abc')).toBe(3);
  expect(utf8ByteLength('ä')).toBe(2);
  expect(utf8ByteLength('€')).toBe(3);
  expect(utf8ByteLength('𝒜')).toBe(4);
  expect(utf8ByteLength('\uD800')).toBe(3);
  expect(utf8ByteLength('\uDC00')).toBe(3);
  expect(utf8ByteLength('a\uD800b')).toBe(5);
});

test('valid envelopes parse and pass the strict schema', () => {
  const parsed = parseRuleImportEnvelope(envelope(rule()));
  expect(parsed).toMatchObject({ ok: true });
  if (parsed.ok) expect(parsed.parsed.rules).toHaveLength(1);
});

test('oversized envelopes are refused before parsing', () => {
  const padding = '"'.repeat(0);
  const huge = `{"schemaVersion":1,"rules":[${' '.repeat(MAX_IMPORT_BYTES)}]}`;
  void padding;
  const parsed = parseRuleImportEnvelope(huge);
  expect(parsed).toMatchObject({ ok: false, code: 'TOO_LARGE' });
});

test('syntactically invalid JSON is refused with a fixed message', () => {
  const parsed = parseRuleImportEnvelope('{"schemaVersion":1,');
  expect(parsed).toMatchObject({ ok: false, code: 'INVALID_JSON' });
});

test('dangerous keys are rejected at every nesting level before app objects are built', () => {
  for (const text of [
    '{"schemaVersion":1,"rules":[],"__proto__":{"x":1}}',
    '{"schemaVersion":1,"rules":[],"nested":{"prototype":1}}',
    '{"schemaVersion":1,"rules":[{"constructor":{}}]}',
    '[[{"__proto__":1}]]',
    '{"a":[{"b":[{"c":{"constructor":1}}]}]}',
  ]) {
    expect(parseRuleImportEnvelope(text)).toMatchObject({ ok: false, code: 'DANGEROUS_KEY' });
  }
});

test('overly deep nesting is refused', () => {
  const deep = '['.repeat(40) + ']'.repeat(40);
  expect(parseRuleImportEnvelope(deep)).toMatchObject({ ok: false, code: 'TOO_DEEP' });
});

test('unknown fields, wrong schema versions and invalid rules are refused by the schema', () => {
  for (const text of [
    '{"schemaVersion":2,"rules":[]}',
    '{"schemaVersion":1,"rules":[],"extra":1}',
    '{"schemaVersion":1,"rules":[{"id":"x"}]}',
  ]) {
    expect(parseRuleImportEnvelope(text)).toMatchObject({ ok: false, code: 'SCHEMA_INVALID' });
  }
});

test('single rules above 8KiB are refused even when schema-valid', () => {
  // Schema-valid but heavy: 16 conditions + 16 exclusions with maximal Token values.
  const condition = (index: number) => ({
    id: `cond-${index}`,
    source: 'meta' as const,
    key: 'generator',
    operator: 'equals' as const,
    value: 'v'.repeat(160),
    caseSensitive: false,
    strength: 'specific' as const,
    weight: 60,
  });
  const exclusion = () => ({
    source: 'meta' as const,
    key: 'generator',
    operator: 'equals' as const,
    value: 'w'.repeat(160),
    caseSensitive: false,
  });
  const big = rule({
    id: 'heavy-rule',
    conditions: Array.from({ length: 16 }, (_, index) => condition(index)),
    exclude: Array.from({ length: 16 }, () => exclusion()),
  });
  expect(ruleByteSize(big)).toBeGreaterThan(8 * 1024);
  const parsed = parseRuleImportEnvelope(envelope(big));
  expect(parsed).toMatchObject({ ok: false, code: 'TOO_LARGE' });
});

test('collisions flag built-in rule ids, technology mismatches and duplicates', () => {
  const bundled = [
    rule({
      id: 'builtin-rule',
      technology: { id: 'wordpress', name: 'WordPress', category: 'cms' },
    }),
  ];
  const imported = [
    rule({ id: 'builtin-rule' }),
    rule({
      id: 'dup',
      technology: { id: 'custom-tech', name: 'Custom Tech', category: 'javascript' },
    }),
    rule({ id: 'dup' }),
    rule({
      id: 'mismatch',
      technology: { id: 'wordpress', name: 'WordPress Plus', category: 'cms' },
    }),
  ];
  const collisions = detectImportCollisions(imported, bundled);
  expect(collisions).toContainEqual({ ruleId: 'builtin-rule', kind: 'builtin-rule-id' });
  expect(collisions).toContainEqual({ ruleId: 'mismatch', kind: 'technology-mismatch' });
  expect(collisions.filter((collision) => collision.kind === 'duplicate-id')).toHaveLength(1);
});

test('merged detection rules include only enabled custom rows, bundled first', () => {
  const bundled = [rule({ id: 'builtin-rule' })];
  const merged = mergedDetectionRules(bundled, [
    { rule: rule({ id: 'enabled-custom' }), enabled: true },
    { rule: rule({ id: 'staged-custom' }), enabled: false },
    // A malformed stored row is skipped rather than breaking detection.
    { rule: { broken: true } as unknown as DetectionRule, enabled: true },
  ]);
  expect(merged.map((entry) => entry.id)).toEqual(['builtin-rule', 'enabled-custom']);
});
