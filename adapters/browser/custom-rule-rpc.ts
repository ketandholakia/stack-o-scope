import {
  MAX_RULE_BYTES,
  RuleRegistrySchema,
  ScanFailure,
  detectImportCollisions,
  mergedDetectionRules,
  parseRuleImportEnvelope,
  utf8ByteLength,
  type CustomRuleRepository,
  type CustomRuleRow,
  type DetectionRule,
  type Request,
  type ScanRepository,
} from '@stack-o-scope/shared';

export interface CustomRuleRpcDeps {
  repository: ScanRepository & CustomRuleRepository;
  bundledRules: readonly DetectionRule[];
  now(): string;
}

type CustomRuleRequest = Extract<Request, { type: `customRule.${string}` }>;

/** Maps repository failures to the safe STORAGE_UNAVAILABLE code; details never leave. */
async function withStorage<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch {
    throw new ScanFailure('STORAGE_UNAVAILABLE');
  }
}

function toRow(rule: DetectionRule, enabled: boolean, now: string): CustomRuleRow {
  return {
    id: rule.id,
    technologyId: rule.technology.id,
    enabled,
    updatedAt: now,
    rule,
  };
}

function assertNoFatalCollisions(
  imported: readonly DetectionRule[],
  deps: CustomRuleRpcDeps,
): void {
  const collisions = detectImportCollisions(imported, deps.bundledRules);
  if (collisions.length > 0) {
    throw new ScanFailure('VALIDATION_FAILED', 'builtin-collision');
  }
}

/**
 * Shared handler for the typed custom-rule RPC (F09). Imports are parsed by the bounded
 * reader, staged disabled, and only activated after a merged-registry gate. Refusals throw
 * ScanFailure codes; raw input content never reaches error messages.
 */
export async function handleCustomRuleRequest(
  request: CustomRuleRequest,
  deps: CustomRuleRpcDeps,
): Promise<
  | {
      state: 'custom-rule-preview';
      rules: DetectionRule[];
      collisions: ReturnType<typeof detectImportCollisions>;
    }
  | {
      state: 'custom-rules';
      rules: Array<{
        id: string;
        technologyId: string;
        name: string;
        enabled: boolean;
        revision: number;
        updatedAt: string;
        sizeBytes: number;
      }>;
    }
  | { state: 'custom-rule-imported'; imported: number }
  | { state: 'custom-rule-updated'; ruleId: string; enabled: boolean }
  | { state: 'custom-rule-saved'; ruleId: string; revision: number }
  | { state: 'custom-rule-deleted'; ruleId: string }
  | { state: 'custom-rule-export'; envelopeText: string }
> {
  switch (request.type) {
    case 'customRule.preview': {
      const parsed = parseRuleImportEnvelope(request.envelopeText);
      if (!parsed.ok) throw new ScanFailure('VALIDATION_FAILED', parsed.code);
      const oversized = parsed.parsed.rules.find(
        (rule) => utf8ByteLength(JSON.stringify(rule)) > MAX_RULE_BYTES,
      );
      if (oversized) throw new ScanFailure('VALIDATION_FAILED', 'TOO_LARGE');
      const collisions = detectImportCollisions(parsed.parsed.rules, deps.bundledRules);
      return { state: 'custom-rule-preview', rules: parsed.parsed.rules, collisions };
    }
    case 'customRule.import': {
      const parsed = parseRuleImportEnvelope(request.envelopeText);
      if (!parsed.ok) throw new ScanFailure('VALIDATION_FAILED', parsed.code);
      const oversized = parsed.parsed.rules.find(
        (rule) => utf8ByteLength(JSON.stringify(rule)) > MAX_RULE_BYTES,
      );
      if (oversized) throw new ScanFailure('VALIDATION_FAILED', 'TOO_LARGE');
      assertNoFatalCollisions(parsed.parsed.rules, deps);
      const now = deps.now();
      await withStorage(async () => {
        for (const rule of parsed.parsed.rules) {
          // Imports never auto-activate: every staged row starts disabled.
          await deps.repository.putCustomRule(toRow(rule, false, now));
        }
      });
      return { state: 'custom-rule-imported', imported: parsed.parsed.rules.length };
    }
    case 'customRule.list': {
      const rows = await withStorage(() => deps.repository.listCustomRules());
      return {
        state: 'custom-rules',
        rules: rows.map((row) => ({
          id: row.rule.id,
          technologyId: row.rule.technology.id,
          name: row.rule.technology.name,
          enabled: row.enabled,
          revision: row.rule.revision,
          updatedAt: row.updatedAt,
          sizeBytes: utf8ByteLength(JSON.stringify(row.rule)),
        })),
      };
    }
    case 'customRule.setEnabled': {
      const row = await withStorage(() => deps.repository.getCustomRule(request.ruleId));
      if (!row) throw new ScanFailure('VALIDATION_FAILED', 'unknown-rule');
      if (request.enabled) {
        await assertActivatable(row, deps);
      }
      await withStorage(() =>
        deps.repository.putCustomRule({ ...row, enabled: request.enabled, updatedAt: deps.now() }),
      );
      return { state: 'custom-rule-updated', ruleId: request.ruleId, enabled: request.enabled };
    }
    case 'customRule.save': {
      const parsed = parseRuleImportEnvelope(
        JSON.stringify({ schemaVersion: 1, rules: [JSON.parse(request.ruleText) as unknown] }),
      );
      if (!parsed.ok) throw new ScanFailure('VALIDATION_FAILED', parsed.code);
      if (parsed.parsed.rules.length !== 1) {
        throw new ScanFailure('VALIDATION_FAILED', 'single-rule-required');
      }
      const rule = parsed.parsed.rules[0]!;
      if (rule.id !== request.ruleId) {
        throw new ScanFailure('VALIDATION_FAILED', 'rule-id-mismatch');
      }
      const existing = await withStorage(() => deps.repository.getCustomRule(request.ruleId));
      if (!existing) throw new ScanFailure('VALIDATION_FAILED', 'unknown-rule');
      // Structural edits bump the revision and re-stage the rule disabled.
      const updatedRule: DetectionRule = {
        ...rule,
        revision: existing.rule.revision + 1,
        enabled: false,
      };
      await withStorage(() =>
        deps.repository.putCustomRule({
          ...toRow(updatedRule, false, deps.now()),
          updatedAt: deps.now(),
        }),
      );
      return { state: 'custom-rule-saved', ruleId: request.ruleId, revision: updatedRule.revision };
    }
    case 'customRule.delete': {
      await withStorage(() => deps.repository.deleteCustomRule(request.ruleId));
      return { state: 'custom-rule-deleted', ruleId: request.ruleId };
    }
    case 'customRule.export': {
      const rows = await withStorage(() => deps.repository.listCustomRules());
      const selected = rows
        .filter((row) => request.ruleIds.includes(row.rule.id))
        .map((row) => row.rule)
        .sort((left, right) => left.id.localeCompare(right.id));
      if (selected.length !== request.ruleIds.length) {
        throw new ScanFailure('VALIDATION_FAILED', 'unknown-rule');
      }
      const envelopeText = `${JSON.stringify({ schemaVersion: 1, rules: selected }, null, 2)}\n`;
      return { state: 'custom-rule-export', envelopeText };
    }
  }
}

/** Activation gate: the merged registry (bundled + enabled custom) must validate. */
async function assertActivatable(row: CustomRuleRow, deps: CustomRuleRpcDeps): Promise<void> {
  const existing = await deps.repository.listCustomRules();
  const merged = mergedDetectionRules(
    deps.bundledRules,
    existing.map((entry) => ({
      rule: entry.rule,
      enabled: entry.rule.id === row.rule.id || entry.enabled,
    })),
  );
  const validated = RuleRegistrySchema.safeParse({
    schemaVersion: 1,
    catalogVersion: 'custom-rule-activation-gate',
    rules: merged,
  });
  if (!validated.success) {
    throw new ScanFailure('VALIDATION_FAILED', 'merged-registry-invalid');
  }
  // The validated rule object must be the stored one after schema normalization.
  if (!validated.data.rules.some((rule) => rule.id === row.rule.id)) {
    throw new ScanFailure('VALIDATION_FAILED', 'merged-registry-invalid');
  }
}
