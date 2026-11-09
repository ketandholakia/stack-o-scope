import { describe, expect, test } from 'vitest';
import {
  detect,
  detectionEngine,
  type DetectionRule,
  type EvidenceFeature,
  type EvidenceSnapshot,
} from '@stack-o-scope/detection-engine';

const detectedAt = '2026-11-04T12:00:00.000Z';
const sources: EvidenceSnapshot['sources'] = {
  dom: 'available',
  'js-global': 'available',
  'script-url': 'available',
  meta: 'available',
  'html-marker': 'available',
  header: 'unavailable',
  'cookie-name': 'available',
  'resource-url': 'available',
  css: 'available',
};

function feature(
  id: string,
  source: EvidenceFeature['source'],
  key: string,
  value: string,
  version?: string,
): EvidenceFeature {
  return {
    id,
    source,
    key,
    value,
    observedAt: detectedAt,
    ...(version ? { version } : {}),
  } as EvidenceFeature;
}

function condition(
  id: string,
  source: EvidenceFeature['source'],
  key: string,
  operator: 'exists' | 'equals' | 'includes' | 'startsWith' | 'endsWith',
  value: string | undefined,
  strength: 'weak' | 'specific' = 'specific',
  weight = 60,
  caseSensitive = false,
): DetectionRule['conditions'][number] {
  return {
    id,
    source,
    key,
    operator,
    ...(value === undefined ? {} : { value }),
    caseSensitive,
    strength,
    weight,
  } as DetectionRule['conditions'][number];
}

function rule(
  id: string,
  technologyId: string,
  conditions: DetectionRule['conditions'],
  options: Partial<Pick<DetectionRule, 'require' | 'exclude' | 'conflictsWith' | 'enabled'>> = {},
): DetectionRule {
  return {
    schemaVersion: 1,
    id,
    revision: 1,
    enabled: options.enabled ?? true,
    technology: { id: technologyId, name: technologyId, category: 'frontend' },
    require: options.require ?? 'all',
    conditions,
    exclude: options.exclude ?? [],
    conflictsWith: options.conflictsWith ?? [],
  };
}

function snapshot(
  features: EvidenceFeature[],
  sourceStatuses: EvidenceSnapshot['sources'] = sources,
): EvidenceSnapshot {
  return {
    schemaVersion: 1,
    scanId: 'scan-test',
    origin: 'https://example.test',
    capturedAt: detectedAt,
    sources: sourceStatuses,
    features,
  };
}

function run(rules: DetectionRule[], features: EvidenceFeature[], sourceStatuses = sources) {
  return detectionEngine.detect(snapshot(features, sourceStatuses), rules, {
    detectedAt,
    catalogVersion: 'test-catalog-1',
    durationMs: 12,
  });
}

describe('pure detection engine', () => {
  test.each([
    ['exists', undefined, 'React 18', true],
    ['equals', 'React 18', 'React 18', true],
    ['includes', 'react', 'React 18', true],
    ['startsWith', 'React', 'React 18', true],
    ['endsWith', '18', 'React 18', true],
    ['equals', 'React', 'React 18', false],
  ] as const)(
    'supports %s literal operator and case normalization',
    (operator, expected, value, matched) => {
      const ruleSet = [
        rule('literal-rule', 'react', [
          condition('signal', 'meta', 'generator', operator, expected),
        ]),
      ];
      const report = run(ruleSet, [feature('feature-one', 'meta', 'generator', value)]);
      expect(report.detections.length > 0).toBe(matched);
      if (matched) expect(report.detections[0]?.technology.id).toBe('react');
    },
  );

  test('case-sensitive matching does not lowercase literal values', () => {
    const ruleSet = [
      rule('sensitive-rule', 'react', [
        condition('signal', 'meta', 'generator', 'equals', 'react', 'specific', 60, true),
      ]),
    ];
    expect(
      run(ruleSet, [feature('feature-one', 'meta', 'generator', 'React')]).detections,
    ).toHaveLength(0);
  });

  test('implements all/any condition semantics and ignores disabled rules', () => {
    const first = feature('meta-feature', 'meta', 'generator', 'wordpress');
    const second = feature('global-feature', 'js-global', 'descriptor', 'react-global');
    const conditions = [
      condition('meta', 'meta', 'generator', 'equals', 'wordpress', 'specific', 40),
      condition('global', 'js-global', 'descriptor', 'exists', undefined, 'specific', 35),
    ];
    const all = rule('all-rule', 'stack', conditions, { require: 'all' });
    const any = rule('any-rule', 'stack', conditions, { require: 'any' });
    expect(run([all], [first]).detections).toHaveLength(0);
    expect(run([any], [first]).detections).toHaveLength(1);
    expect(run([all], [first, second]).detections[0]?.confidence).toBe(75);
    expect(
      run([rule('disabled-rule', 'stack', conditions, { enabled: false })], [first, second])
        .detections,
    ).toHaveLength(0);
  });

  test('exclusions disqualify positive matches and unavailable exclusions are diagnosed', () => {
    const positive = condition(
      'positive',
      'meta',
      'generator',
      'equals',
      'wordpress',
      'specific',
      60,
    );
    const exclusion = {
      source: 'cookie-name',
      key: 'name',
      operator: 'equals',
      value: 'wordpress-test-cookie',
      caseSensitive: false,
    } as const;
    const candidate = feature('meta-feature', 'meta', 'generator', 'wordpress');
    const cookie = feature('cookie-feature', 'cookie-name', 'name', 'wordpress-test-cookie');
    expect(
      run(
        [rule('excluded-rule', 'wordpress', [positive], { exclude: [exclusion] })],
        [candidate, cookie],
      ).detections,
    ).toHaveLength(0);

    const missingSources = { ...sources, 'cookie-name': 'unavailable' as const };
    const report = run(
      [rule('unavailable-exclusion', 'wordpress', [positive], { exclude: [exclusion] })],
      [candidate],
      missingSources,
    );
    expect(report.detections).toHaveLength(1);
    expect(report.diagnostics).toContain('EXCLUSION_UNAVAILABLE');
  });

  test('inaccessible positive sources do not match and remain explicit', () => {
    const missing = { ...sources, meta: 'unavailable' as const };
    const report = run(
      [
        rule('requires-meta', 'wordpress', [
          condition('meta', 'meta', 'generator', 'exists', undefined),
        ]),
      ],
      [],
      missing,
    );
    expect(report.detections).toHaveLength(0);
    expect(report.diagnostics).toContain('INSUFFICIENT_EVIDENCE');
    expect(report.snapshot.sources.meta).toBe('unavailable');

    const partial = run([], [], { ...sources, css: 'failed' });
    expect(partial.status).toBe('partial');
    expect(partial.diagnostics).toContain('SOURCE_FAILED');
  });

  test('enforces weak-only and score/label thresholds', () => {
    const weak = rule('weak-only', 'laravel', [
      condition('php', 'script-url', 'asset', 'equals', 'php', 'weak', 20),
      condition('xsrf', 'cookie-name', 'name', 'equals', 'xsrf-token', 'weak', 20),
    ]);
    const weakOnly = run(
      [weak],
      [
        feature('php', 'script-url', 'asset', 'php'),
        feature('xsrf', 'cookie-name', 'name', 'xsrf-token'),
      ],
    );
    expect(weakOnly.detections).toHaveLength(0);
    expect(weakOnly.diagnostics).toContain('INSUFFICIENT_EVIDENCE');

    const at30 = run(
      [
        rule('weight-30', 'tech-30', [
          condition('one', 'meta', 'generator', 'exists', undefined, 'specific', 30),
        ]),
      ],
      [feature('f30', 'meta', 'generator', 'one')],
    );
    expect(at30.detections[0]).toMatchObject({ confidence: 30, confidenceLevel: 'low' });
    const at60 = run(
      [
        rule('weight-60', 'tech-60', [
          condition('one', 'meta', 'generator', 'exists', undefined, 'specific', 60),
        ]),
      ],
      [feature('f60', 'meta', 'generator', 'one')],
    );
    expect(at60.detections[0]).toMatchObject({ confidence: 60, confidenceLevel: 'medium' });
    const at85 = run(
      [
        rule('weight-85', 'tech-85', [
          condition('meta', 'meta', 'generator', 'exists', undefined, 'specific', 50),
          condition('global', 'js-global', 'descriptor', 'exists', undefined, 'specific', 35),
        ]),
      ],
      [
        feature('fmeta', 'meta', 'generator', 'one'),
        feature('fglobal', 'js-global', 'descriptor', 'one'),
      ],
    );
    expect(at85.detections[0]).toMatchObject({ confidence: 85, confidenceLevel: 'high' });
  });

  test('caps a single specific family at 84 and applies correlation-family maxima', () => {
    const assets = run(
      [
        rule('script-rule', 'asset-tech', [
          condition('script', 'script-url', 'asset', 'exists', undefined, 'specific', 70),
        ]),
        rule('resource-rule', 'asset-tech', [
          condition('resource', 'resource-url', 'asset', 'exists', undefined, 'specific', 70),
        ]),
      ],
      [
        feature('script-one', 'script-url', 'asset', 'react'),
        feature('resource-one', 'resource-url', 'asset', 'react'),
      ],
    );
    expect(assets.detections[0]?.confidence).toBe(70);

    const markup = run(
      [
        rule('dom-rule', 'markup-tech', [
          condition('dom', 'dom', 'marker', 'exists', undefined, 'specific', 55),
        ]),
        rule('css-rule', 'markup-tech', [
          condition('css', 'css', 'marker', 'exists', undefined, 'specific', 55),
        ]),
        rule('html-rule', 'markup-tech', [
          condition('html', 'html-marker', 'marker', 'exists', undefined, 'specific', 75),
        ]),
      ],
      [
        feature('dom-one', 'dom', 'marker', 'react-root'),
        feature('css-one', 'css', 'marker', 'react-root'),
        feature('html-one', 'html-marker', 'marker', 'react-root'),
      ],
    );
    expect(markup.detections[0]?.confidence).toBe(75);
    expect(markup.detections[0]?.confidenceLevel).toBe('medium');
  });

  test('canonical repeated observations and multiple rules never multiply one signal', () => {
    const observations = [
      feature('z-duplicate', 'meta', 'generator', 'wordpress'),
      feature('a-canonical', 'meta', 'generator', 'wordpress'),
    ];
    const repeatedRules = [
      rule('rule-60', 'wordpress', [
        condition('signal-60', 'meta', 'generator', 'exists', undefined, 'specific', 60),
      ]),
      rule('rule-75', 'wordpress', [
        condition('signal-75', 'meta', 'generator', 'equals', 'wordpress', 'specific', 75),
      ]),
    ];
    const report = run(repeatedRules, observations);
    expect(report.detections[0]?.confidence).toBe(75);
    expect(report.detections[0]?.evidenceIds).toEqual(['a-canonical']);
    expect(report.ruleRevisions.map((entry) => entry.id)).toEqual(['rule-60', 'rule-75']);
    expect(report.snapshot.features).toHaveLength(1);
  });

  test('conflicting technologies retain evidence and are capped at 59', () => {
    const features = [
      feature('meta-one', 'meta', 'generator', 'wordpress'),
      feature('global-one', 'js-global', 'descriptor', 'react-global'),
    ];
    const rules = [
      rule(
        'react-rule',
        'react',
        [
          condition('meta', 'meta', 'generator', 'exists', undefined, 'specific', 50),
          condition('global', 'js-global', 'descriptor', 'exists', undefined, 'specific', 40),
        ],
        { conflictsWith: ['wordpress'] },
      ),
      rule('wordpress-rule', 'wordpress', [
        condition('meta', 'meta', 'generator', 'exists', undefined, 'specific', 50),
        condition('global', 'js-global', 'descriptor', 'exists', undefined, 'specific', 40),
      ]),
    ];
    const report = run(rules, features);
    expect(report.detections).toHaveLength(2);
    expect(
      report.detections.every((entry) => entry.status === 'conflicted' && entry.confidence === 59),
    ).toBe(true);
    expect(report.technologyConflicts).toEqual([{ technologyIds: ['react', 'wordpress'] }]);
    expect(report.diagnostics).toContain('TECHNOLOGY_CONFLICT');
    expect(report.snapshot.features).toHaveLength(2);
  });

  test('uses direct normalized version evidence and exposes disagreement without choosing one', () => {
    const versionRule = rule('wordpress-version', 'wordpress', [
      condition('generator', 'meta', 'generator', 'equals', 'wordpress', 'specific', 60),
    ]);
    const agreed = run([versionRule], [feature('v1', 'meta', 'generator', 'wordpress', '6.5')]);
    expect(agreed.detections[0]?.version).toEqual({ value: '6.5', evidenceIds: ['v1'] });

    const conflicted = run(
      [versionRule],
      [
        feature('v65', 'meta', 'generator', 'wordpress', '6.5'),
        feature('v66', 'meta', 'generator', 'wordpress', '6.6'),
      ],
    );
    expect(conflicted.detections[0]?.version).toBeUndefined();
    expect(conflicted.versionConflicts).toEqual([
      {
        technologyId: 'wordpress',
        candidateCount: 2,
        overflow: false,
        candidates: [
          { value: '6.5', evidenceIds: ['v65'] },
          { value: '6.6', evidenceIds: ['v66'] },
        ],
      },
    ]);
    expect(conflicted.diagnostics).toContain('VERSION_CONFLICT');

    const unsupported = run(
      [
        rule('global-version', 'react', [
          condition('global', 'js-global', 'descriptor', 'exists', undefined, 'specific', 60),
        ]),
      ],
      [feature('global-v', 'js-global', 'descriptor', 'react-global', '18.2')],
    );
    expect(unsupported.detections[0]?.version).toBeUndefined();
  });

  test('marks version candidate overflow instead of silently selecting a subset as complete', () => {
    const versionRule = rule('bounded-version-rule', 'wordpress', [
      condition('generator', 'meta', 'generator', 'equals', 'wordpress', 'specific', 60),
    ]);
    const observations = Array.from({ length: 18 }, (_, index) =>
      feature(
        `version-${String(index).padStart(2, '0')}`,
        'meta',
        'generator',
        'wordpress',
        `${index + 1}`,
      ),
    );
    const report = run([versionRule], observations);
    expect(report.detections[0]?.version).toBeUndefined();
    expect(report.versionConflicts?.[0]).toMatchObject({
      candidateCount: 18,
      overflow: true,
      candidates: expect.any(Array),
    });
    expect(report.versionConflicts?.[0]?.candidates).toHaveLength(16);
  });

  test('projects only matched evidence and emits stable output independent of input ordering', () => {
    const rules = [
      rule('used-rule', 'wordpress', [
        condition('wp', 'meta', 'generator', 'equals', 'wordpress', 'specific', 60),
      ]),
      rule('unused-rule', 'other', [
        condition('other', 'meta', 'generator', 'equals', 'other', 'specific', 60),
      ]),
    ];
    const features = [
      feature('unmatched', 'meta', 'generator', 'other-page-canary'),
      feature('matched', 'meta', 'generator', 'wordpress'),
    ];
    const report = run(rules, features);
    const reversed = run([...rules].reverse(), [...features].reverse());
    expect(report).toEqual(reversed);
    expect(report.snapshot.features.map((entry) => entry.id)).toEqual(['matched']);
    expect(report.ruleRevisions).toEqual([{ id: 'used-rule', revision: 1 }]);
    expect(JSON.stringify(report)).not.toContain('other-page-canary');
  });

  test('rejects invalid registry metadata and malformed snapshots', () => {
    const duplicate = rule('same-rule', 'one', [
      condition('one', 'meta', 'generator', 'exists', undefined),
    ]);
    const conflictingMetadata = {
      ...duplicate,
      id: 'other-rule',
      technology: { ...duplicate.technology, name: 'Renamed' },
    };
    expect(() =>
      run([duplicate, conflictingMetadata], [feature('f', 'meta', 'generator', 'x')]),
    ).toThrow('Invalid detection rule registry');
    expect(() =>
      detect({ ...snapshot([]), origin: 'https://example.test/path' }, [], {
        detectedAt,
        catalogVersion: 'test',
        durationMs: 0,
      }),
    ).toThrow('Invalid evidence snapshot');
  });
});

describe('detection explanations', () => {
  test('attributes each family maximum to its winning rule and condition', () => {
    const report = run(
      [
        rule('umami-script', 'umami', [
          condition('umami-asset', 'script-url', 'asset', 'equals', 'umami', 'specific', 30),
        ]),
        rule('umami-global', 'umami', [
          condition(
            'umami-desc',
            'js-global',
            'descriptor',
            'equals',
            'umami-global',
            'specific',
            35,
          ),
        ]),
      ],
      [
        feature('script-one', 'script-url', 'asset', 'umami'),
        feature('global-one', 'js-global', 'descriptor', 'umami-global'),
      ],
    );
    expect(report.detections[0]?.explanation).toEqual({
      families: [
        {
          family: 'assets',
          weight: 30,
          ruleId: 'umami-script',
          conditionId: 'umami-asset',
          strength: 'specific',
        },
        {
          family: 'js-global',
          weight: 35,
          ruleId: 'umami-global',
          conditionId: 'umami-desc',
          strength: 'specific',
        },
      ],
      caps: [],
    });
  });

  test('records the family maximum, never a sum, with the winning condition', () => {
    const report = run(
      [
        rule('woo-script', 'woo', [
          condition('woo-js', 'script-url', 'asset', 'equals', 'woo', 'specific', 35),
          condition('woo-css', 'resource-url', 'asset', 'equals', 'woo', 'specific', 20),
        ]),
      ],
      [
        feature('script-one', 'script-url', 'asset', 'woo'),
        feature('resource-one', 'resource-url', 'asset', 'woo'),
      ],
    );
    expect(report.detections[0]?.confidence).toBe(35);
    expect(report.detections[0]?.explanation?.families).toEqual([
      {
        family: 'assets',
        weight: 35,
        ruleId: 'woo-script',
        conditionId: 'woo-js',
        strength: 'specific',
      },
    ]);
  });

  test('flags the single-specific-family cap on one-family findings', () => {
    const report = run(
      [
        rule('meta-rule', 'cms', [
          condition('gen', 'meta', 'generator', 'equals', 'cms', 'specific', 60),
        ]),
      ],
      [feature('gen-one', 'meta', 'generator', 'cms')],
    );
    expect(report.detections[0]?.confidence).toBe(60);
    expect(report.detections[0]?.explanation?.caps).toEqual(['SINGLE_SPECIFIC_FAMILY_CAP_84']);
  });

  test('flags both caps in fixed order on a conflicted single-family finding', () => {
    const left = rule('left-tech', 'left', [
      condition('left-cond', 'meta', 'generator', 'equals', 'stack', 'specific', 60),
    ]);
    const right = rule('right-tech', 'right', [
      condition('right-cond', 'meta', 'generator', 'equals', 'stack', 'specific', 60),
      {
        id: 'conflict',
        source: 'dom',
        key: 'marker',
        operator: 'equals',
        value: 'left-root',
        caseSensitive: false,
        strength: 'specific',
        weight: 50,
      },
    ]);
    const report = run(
      [left, { ...right, conflictsWith: ['left'] }],
      [
        feature('gen-one', 'meta', 'generator', 'stack'),
        feature('root-one', 'dom', 'marker', 'left-root'),
      ],
    );
    const conflicted = report.detections.find((detection) => detection.status === 'conflicted');
    expect(conflicted?.confidence).toBe(59);
    expect(conflicted?.explanation?.caps).toEqual([
      'SINGLE_SPECIFIC_FAMILY_CAP_84',
      'CONFLICT_CAP_59',
    ]);
  });

  test('omits explanations for insufficient scores that stay diagnostic-only', () => {
    const report = run(
      [
        rule('weak-rule', 'weakly', [
          condition('weak-cond', 'meta', 'generator', 'equals', 'weakly', 'weak', 15),
        ]),
      ],
      [feature('gen-one', 'meta', 'generator', 'weakly')],
    );
    expect(report.detections).toHaveLength(0);
    expect(report.diagnostics).toContain('INSUFFICIENT_EVIDENCE');
  });
});
