import {
  CollectorPayloadSchema,
  CONTRACT_SCHEMA_VERSION,
  EVIDENCE_SOURCES,
  EvidenceCollectionSchema,
  MAX_EVIDENCE_BYTES,
  MAX_SESSION_JOBS,
  ScanSessionSchema,
  type EvidenceCollection,
  type ScanErrorCode,
  type ScanJob,
  type ScanSession,
  type ScanReport,
} from '@stack-o-scope/shared';

const COLLECTION_TIMEOUT_MS = 2_000;
const SESSION_KEY = 'scan-session-v1';

// The typed failure class lives in the contract layer so browser handlers and the
// background share it; re-exported here for the scan pipeline's existing import paths.
import { ScanFailure } from '@stack-o-scope/shared';
export { ScanFailure };

/**
 * Parsed check that a scan.start sender URL is the bundled popup document of this extension.
 * Accepts any URL string on the extension origin whose path is exactly /popup.html. Compares
 * protocol and host rather than URL.origin because non-special schemes (chrome-extension:) have
 * a null opaque origin in URL parsers outside the browser.
 */
export function isAuthorizedPopupSenderUrl(senderUrl: unknown, popupUrl: string): boolean {
  if (typeof senderUrl !== 'string' || typeof popupUrl !== 'string') return false;
  try {
    const sender = new URL(senderUrl);
    const popup = new URL(popupUrl);
    return (
      sender.protocol === popup.protocol &&
      sender.host === popup.host &&
      sender.pathname === '/popup.html'
    );
  } catch {
    return false;
  }
}

export interface ScanTarget {
  readonly tabId: number;
  readonly url: string;
  readonly documentId: string;
}

export interface ScanPlatform {
  inspect(tabId: number): Promise<ScanTarget>;
  collect(target: ScanTarget): Promise<unknown>;
  stillCurrent(target: ScanTarget): Promise<boolean>;
  stillCurrentReport?(tabId: number, documentId: string, origin: string): Promise<boolean>;
  detect?(collection: EvidenceCollection): Promise<ScanReport>;
  /** Best-effort durable-history hook; rejections never affect the scan result. */
  archive?(report: ScanReport, tabId: number): Promise<void>;
  now(): string;
  id(): string;
}

export interface SessionStorage {
  get(key: string): Promise<unknown>;
  set(value: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

export type ScanResult =
  | { readonly state: 'accepted'; readonly scanId: string }
  | { readonly state: 'queued' | 'running'; readonly scanId: string }
  | {
      readonly state: 'collected';
      readonly scanId: string;
      readonly collection: EvidenceCollection;
      readonly storageWarning: boolean;
    }
  | {
      readonly state: 'completed';
      readonly scanId: string;
      readonly report: ScanReport;
      readonly storageWarning: boolean;
    }
  | {
      readonly state: 'failed' | 'interrupted' | 'superseded';
      readonly scanId: string;
      readonly code: ScanErrorCode;
    }
  | { readonly state: 'empty' };

function safeOrigin(rawUrl: string): string | undefined {
  try {
    const url = new URL(rawUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
      return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}

function failureCode(error: unknown): ScanErrorCode {
  if (error instanceof ScanFailure) return error.code;
  // Remaining errors originate from Chrome APIs, which expose no typed codes; match only the
  // documented message fragments of those APIs and never our own controlled error text.
  const message = error instanceof Error ? error.message : String(error);
  if (
    /restricted|cannot access contents of url|chrome:\/\/|edge:\/\/|chrome web store/i.test(message)
  )
    return 'RESTRICTED_PAGE';
  if (/permission|activeTab|cannot access contents/i.test(message)) return 'ACCESS_REQUIRED';
  if (/no tab|tab not found|no tab with id/i.test(message)) return 'UNSUPPORTED_URL';
  if (/frame|navigation|context invalidated/i.test(message)) return 'NAVIGATED';
  if (/timeout/i.test(message)) return 'COLLECTOR_TIMEOUT';
  return 'INTERNAL_ERROR';
}

function sanitizeCollectorPayload(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new ScanFailure('VALIDATION_FAILED', 'validation-failed');
  if (Reflect.ownKeys(input).length !== 2)
    throw new ScanFailure('VALIDATION_FAILED', 'validation-failed');
  const root = Object.getOwnPropertyDescriptors(input);
  const sourcesDescriptor = root.sources;
  const featuresDescriptor = root.features;
  if (
    !sourcesDescriptor ||
    !('value' in sourcesDescriptor) ||
    !featuresDescriptor ||
    !('value' in featuresDescriptor)
  ) {
    throw new ScanFailure('VALIDATION_FAILED', 'validation-failed');
  }
  const rawSources = sourcesDescriptor.value;
  const rawFeatures = featuresDescriptor.value;
  if (
    !rawSources ||
    typeof rawSources !== 'object' ||
    Array.isArray(rawSources) ||
    !Array.isArray(rawFeatures)
  ) {
    throw new ScanFailure('VALIDATION_FAILED', 'validation-failed');
  }
  if (rawFeatures.length > 2000)
    throw new ScanFailure('VALIDATION_FAILED', 'collector-payload-too-large');
  // Derived from the shared schema so adding an evidence source does not silently break scans.
  if (Reflect.ownKeys(rawSources).length !== EVIDENCE_SOURCES.length)
    throw new ScanFailure('VALIDATION_FAILED', 'validation-failed');
  const sourceDescriptors = Object.getOwnPropertyDescriptors(rawSources);
  const sources: Record<string, unknown> = {};
  let bytes = 0;
  const stringBytes = (value: string) => {
    if (value.length > MAX_EVIDENCE_BYTES)
      throw new ScanFailure('VALIDATION_FAILED', 'collector-payload-too-large');
    return new TextEncoder().encode(value).byteLength;
  };
  for (const [key, descriptor] of Object.entries(sourceDescriptors)) {
    if (!('value' in descriptor) || typeof descriptor.value !== 'string')
      throw new ScanFailure('VALIDATION_FAILED', 'validation-failed');
    bytes += stringBytes(key) + stringBytes(descriptor.value);
    if (bytes > MAX_EVIDENCE_BYTES)
      throw new ScanFailure('VALIDATION_FAILED', 'collector-payload-too-large');
    sources[key] = descriptor.value;
  }
  const features: unknown[] = [];
  for (let index = 0; index < rawFeatures.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(rawFeatures, String(index));
    if (
      !descriptor ||
      !('value' in descriptor) ||
      !descriptor.value ||
      typeof descriptor.value !== 'object'
    ) {
      throw new ScanFailure('VALIDATION_FAILED', 'validation-failed');
    }
    if (Reflect.ownKeys(descriptor.value).length > 4)
      throw new ScanFailure('VALIDATION_FAILED', 'validation-failed');
    const fields = Object.getOwnPropertyDescriptors(descriptor.value);
    const feature: Record<string, unknown> = {};
    for (const [key, field] of Object.entries(fields)) {
      if (!('value' in field) || typeof field.value !== 'string')
        throw new ScanFailure('VALIDATION_FAILED', 'validation-failed');
      bytes += stringBytes(key) + stringBytes(field.value);
      if (bytes > MAX_EVIDENCE_BYTES)
        throw new ScanFailure('VALIDATION_FAILED', 'collector-payload-too-large');
      feature[key] = field.value;
    }
    features.push(feature);
  }
  return CollectorPayloadSchema.parse({ sources, features });
}

export class ScanCoordinator {
  private readonly currentByTab = new Map<number, string>();
  private readonly volatileJobs = new Map<string, ScanJob>();
  private writeTail: Promise<void> = Promise.resolve();
  private generation = 0;
  private resetTail: Promise<void> = Promise.resolve();
  private readonly archives = new Set<Promise<void>>();

  constructor(
    private readonly platform: ScanPlatform,
    private readonly storage: SessionStorage,
  ) {}

  async start(tabId: number): Promise<Extract<ScanResult, { state: 'accepted' }>> {
    const reset = this.resetTail;
    await reset;
    if (reset !== this.resetTail) return this.start(tabId);
    const generation = this.generation;
    const scanId = this.platform.id();
    const requestedAt = this.platform.now();
    const priorId = this.currentByTab.get(tabId);
    this.currentByTab.set(tabId, scanId);
    if (priorId) await this.finish(priorId, 'superseded', 'INTERRUPTED');
    if (generation !== this.generation) return { state: 'accepted', scanId };

    const job: ScanJob = {
      scanId,
      tabId,
      requestedAt,
      updatedAt: requestedAt,
      state: 'queued',
      storageWarning: false,
    };
    await this.updateJob(job, generation);
    if (generation === this.generation)
      void this.run(job, generation).catch(() => this.finish(scanId, 'failed', 'INTERNAL_ERROR'));
    return { state: 'accepted', scanId };
  }

  /** Invalidate old work immediately, then drain writes before deleting any data. */
  resetAll(clearDurableData: () => Promise<void>): Promise<void> {
    this.generation++;
    this.currentByTab.clear();
    this.volatileJobs.clear();
    const reset = this.resetTail
      .catch(() => undefined)
      .then(async () => {
        await this.writeTail;
        await Promise.allSettled([...this.archives]);
        await this.storage.remove(SESSION_KEY);
        await clearDurableData();
      });
    this.resetTail = reset;
    return reset;
  }

  async get(scanId: string): Promise<ScanResult> {
    const generation = this.generation;
    const session = await this.readSession();
    if (generation !== this.generation) return { state: 'empty' };
    const job =
      this.volatileJobs.get(scanId) ?? session.jobs.find((entry) => entry.scanId === scanId);
    if (!job) return { state: 'empty' };
    if (job.state === 'completed' && job.report) {
      const current =
        !this.platform.stillCurrentReport ||
        (await this.platform.stillCurrentReport(job.tabId, job.documentId!, job.origin!));
      if (generation !== this.generation) return { state: 'empty' };
      if (!current) {
        await this.invalidate(job);
        return { state: 'failed', scanId, code: 'NAVIGATED' };
      }
      return { state: 'completed', scanId, report: job.report, storageWarning: job.storageWarning };
    }
    if (job.state === 'queued' || job.state === 'running') return { state: job.state, scanId };
    if (job.state === 'collected' && job.collection) {
      return {
        state: 'collected',
        scanId,
        collection: job.collection,
        storageWarning: job.storageWarning,
      };
    }
    if (job.state === 'interrupted') return { state: 'interrupted', scanId, code: 'INTERRUPTED' };
    return {
      state: job.state === 'superseded' ? 'superseded' : 'failed',
      scanId,
      code: job.code ?? 'INTERNAL_ERROR',
    };
  }

  async latest(tabId: number): Promise<ScanResult> {
    const session = await this.readSession();
    const job =
      [...this.volatileJobs.values()].reverse().find((entry) => entry.tabId === tabId) ??
      session.jobs.find((entry) => entry.tabId === tabId);
    return job ? this.get(job.scanId) : { state: 'empty' };
  }

  async recover(): Promise<void> {
    const generation = this.generation;
    const session = await this.readSession();
    if (generation !== this.generation) return;
    for (const job of session.jobs) {
      if (job.state === 'queued' || job.state === 'running') {
        await this.updateJob(
          {
            ...job,
            state: 'interrupted',
            code: 'INTERRUPTED',
            updatedAt: this.platform.now(),
          },
          generation,
        );
      }
    }
    this.currentByTab.clear();
    this.volatileJobs.clear();
  }

  async navigationChanged(tabId: number): Promise<void> {
    const generation = this.generation;
    const scanId = this.currentByTab.get(tabId);
    const volatileJob = [...this.volatileJobs.values()]
      .reverse()
      .find((entry) => entry.tabId === tabId);
    // Tabs with no in-memory scan state cannot have work to invalidate; skip the storage read.
    if (scanId === undefined && volatileJob === undefined) return;
    if (scanId !== undefined) {
      this.currentByTab.delete(tabId);
      await this.finish(scanId, 'failed', 'NAVIGATED');
    }
    const job =
      volatileJob ?? (await this.readSession()).jobs.find((entry) => entry.tabId === tabId);
    if (generation === this.generation && job?.state === 'completed') await this.invalidate(job);
  }

  private async invalidate(job: ScanJob): Promise<void> {
    await this.updateJob({
      scanId: job.scanId,
      tabId: job.tabId,
      requestedAt: job.requestedAt,
      updatedAt: this.platform.now(),
      state: 'failed',
      code: 'NAVIGATED',
      storageWarning: job.storageWarning,
    });
  }

  private async run(initialJob: ScanJob, generation: number): Promise<void> {
    const scanId = initialJob.scanId;
    const active = () =>
      generation === this.generation && this.currentByTab.get(initialJob.tabId) === scanId;
    try {
      const target = await this.platform.inspect(initialJob.tabId);
      const origin = safeOrigin(target.url);
      if (!origin) throw new ScanFailure('UNSUPPORTED_URL', 'unsupported-url');
      if (!active()) return;
      await this.updateJob({
        ...initialJob,
        origin,
        documentId: target.documentId,
        state: 'running',
        updatedAt: this.platform.now(),
      });

      if (generation !== this.generation) return;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const rawPayload = await Promise.race([
        this.platform.collect(target),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new ScanFailure('COLLECTOR_TIMEOUT')),
            COLLECTION_TIMEOUT_MS,
          );
        }),
      ]).finally(() => {
        if (timeout !== undefined) clearTimeout(timeout);
      });
      if (!active()) return;
      const currentAfterCollection = await this.platform.stillCurrent(target);
      if (!active()) return;
      if (!currentAfterCollection) {
        await this.finish(scanId, 'failed', 'NAVIGATED');
        return;
      }
      const payload = sanitizeCollectorPayload(rawPayload);
      const capturedAt = this.platform.now();
      const collection = EvidenceCollectionSchema.parse({
        schemaVersion: CONTRACT_SCHEMA_VERSION,
        snapshot: {
          schemaVersion: CONTRACT_SCHEMA_VERSION,
          scanId,
          origin,
          capturedAt,
          sources: payload.sources,
          features: payload.features.map((feature, index) => ({
            ...feature,
            id: `feature-${index + 1}`,
            observedAt: capturedAt,
          })),
        },
        durationMs: Math.max(
          0,
          Math.min(5000, Date.parse(capturedAt) - Date.parse(initialJob.requestedAt)),
        ),
        status: Object.values(payload.sources).some((status) =>
          ['failed', 'truncated'].includes(status),
        )
          ? 'partial'
          : 'complete',
        diagnostics: [
          ...new Set(
            Object.values(payload.sources).flatMap((status) =>
              status === 'failed'
                ? ['SOURCE_FAILED' as const]
                : status === 'truncated'
                  ? ['SOURCE_TRUNCATED' as const]
                  : [],
            ),
          ),
        ],
      });
      const report = (await this.platform.detect?.(collection)) ?? null;
      if (!active()) return;
      const currentBeforePublish = await this.platform.stillCurrent(target);
      if (!active()) return;
      if (!currentBeforePublish) {
        await this.finish(scanId, 'failed', 'NAVIGATED');
        return;
      }
      const completedJob: ScanJob = {
        scanId,
        tabId: initialJob.tabId,
        origin,
        documentId: target.documentId,
        requestedAt: initialJob.requestedAt,
        updatedAt: this.platform.now(),
        state: report ? 'completed' : 'collected',
        ...(report ? { report } : { collection }),
        storageWarning: false,
      };
      const saved = await this.updateJob(completedJob, generation);
      if (!active()) return;
      if (!saved) this.volatileJobs.set(scanId, { ...completedJob, storageWarning: true });
      // Durable history is opt-in and best-effort; a failed write never affects the
      // already-published report.
      if (report) {
        try {
          const archive = this.platform.archive?.(report, initialJob.tabId);
          if (archive) {
            this.archives.add(archive);
            try {
              await archive;
            } finally {
              this.archives.delete(archive);
            }
          }
        } catch {
          /* History write failures keep the live report visible. */
        }
      }
    } catch (error) {
      if (!active()) return;
      await this.finish(scanId, 'failed', failureCode(error));
    }
  }

  private async finish(
    scanId: string,
    state: 'failed' | 'interrupted' | 'superseded',
    code: ScanErrorCode,
  ): Promise<void> {
    const generation = this.generation;
    const session = await this.readSession();
    const job = session.jobs.find((entry) => entry.scanId === scanId);
    if (!job || ['failed', 'interrupted', 'superseded'].includes(job.state)) return;
    await this.updateJob(
      {
        scanId: job.scanId,
        tabId: job.tabId,
        requestedAt: job.requestedAt,
        storageWarning: job.storageWarning,
        state,
        code: state === 'interrupted' ? 'INTERRUPTED' : code,
        updatedAt: this.platform.now(),
      },
      generation,
    );
  }

  private async updateJob(job: ScanJob, generation = this.generation): Promise<boolean> {
    if (generation !== this.generation) return false;
    this.volatileJobs.set(job.scanId, job);
    while (this.volatileJobs.size > MAX_SESSION_JOBS) {
      this.volatileJobs.delete(this.volatileJobs.keys().next().value!);
    }
    const write = this.writeTail.then(async () => {
      if (generation !== this.generation) return;
      const session = await this.readSession();
      if (generation !== this.generation) return;
      const jobs = [job, ...session.jobs.filter((entry) => entry.scanId !== job.scanId)].slice(
        0,
        MAX_SESSION_JOBS,
      );
      const parsed = ScanSessionSchema.safeParse({ schemaVersion: CONTRACT_SCHEMA_VERSION, jobs });
      if (!parsed.success) throw new Error('invalid-session-state');
      await this.storage.set({ [SESSION_KEY]: parsed.data });
    });
    this.writeTail = write.catch(() => undefined);
    try {
      await write;
      return true;
    } catch {
      if (generation === this.generation)
        this.volatileJobs.set(job.scanId, { ...job, storageWarning: true });
      return false;
    }
  }

  private async readSession(): Promise<ScanSession> {
    try {
      const raw = await this.storage.get(SESSION_KEY);
      const parsed = ScanSessionSchema.safeParse(raw);
      if (!parsed.success)
        return {
          schemaVersion: CONTRACT_SCHEMA_VERSION,
          jobs: [...this.volatileJobs.values()].slice(0, MAX_SESSION_JOBS),
        };
      const merged = new Map(parsed.data.jobs.map((job) => [job.scanId, job]));
      for (const job of this.volatileJobs.values()) merged.set(job.scanId, job);
      // Newest first, so the bounded session never evicts the most recent job.
      const jobs = [...merged.values()].sort(
        (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
      );
      return {
        schemaVersion: CONTRACT_SCHEMA_VERSION,
        jobs: jobs.slice(0, MAX_SESSION_JOBS),
      };
    } catch {
      return {
        schemaVersion: CONTRACT_SCHEMA_VERSION,
        jobs: [...this.volatileJobs.values()].slice(0, MAX_SESSION_JOBS),
      };
    }
  }
}
