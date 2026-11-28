// Main-thread entry point for the fingerprint worker.
import type { StlFingerprint } from './fingerprint.ts';
import { MAX_FILE_BYTES, StlError, type StlErrorCode } from './stl.ts';
import type { AnalyzeRequest, AnalyzeResponse } from './worker.ts';

export interface Analysis {
  fingerprint: StlFingerprint;
  positions: Float32Array;
  /** Time spent parsing and fingerprinting in the worker, on this device. */
  elapsedMs: number;
}

export class AnalysisError extends Error {
  readonly code: StlErrorCode | 'UNKNOWN';

  constructor(code: StlErrorCode | 'UNKNOWN', message: string) {
    super(message);
    this.name = 'AnalysisError';
    this.code = code;
  }
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (a: Analysis) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<AnalyzeResponse>) => {
    const message = event.data;
    const entry = pending.get(message.id);
    if (!entry) return;
    pending.delete(message.id);
    if (message.ok) {
      entry.resolve({ fingerprint: message.fingerprint, positions: message.positions, elapsedMs: message.elapsedMs });
    } else {
      entry.reject(new AnalysisError(message.code, message.message));
    }
  };
  worker.onerror = () => {
    for (const entry of pending.values()) {
      entry.reject(new AnalysisError('UNKNOWN', 'The file could not be analysed in this browser.'));
    }
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/** Checks the size limit before the file is read into memory. */
export function assertWithinSizeLimit(byteLength: number): void {
  if (byteLength > MAX_FILE_BYTES) {
    throw new StlError(
      'FILE_TOO_LARGE',
      `The file is larger than the ${MAX_FILE_BYTES / (1024 * 1024)} MiB limit.`,
    );
  }
}

export function analyze(bytes: ArrayBuffer): Promise<Analysis> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const request: AnalyzeRequest = { id, bytes };
    getWorker().postMessage(request, [bytes]);
  });
}
