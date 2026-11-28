// Web Worker: parses and fingerprints an STL off the main thread. The file
// never leaves the device.
import { analyzeStl } from './fingerprint.ts';
import { StlError, type StlErrorCode } from './stl.ts';
import type { StlFingerprint } from './fingerprint.ts';

export interface AnalyzeRequest {
  id: number;
  bytes: ArrayBuffer;
}

export type AnalyzeResponse =
  | { id: number; ok: true; fingerprint: StlFingerprint; positions: Float32Array; elapsedMs: number }
  | { id: number; ok: false; code: StlErrorCode | 'UNKNOWN'; message: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<AnalyzeRequest>) => void) | null;
  postMessage(message: AnalyzeResponse, transfer?: Transferable[]): void;
};

scope.onmessage = async (event) => {
  const { id, bytes } = event.data;
  try {
    const started = performance.now();
    const { fingerprint, positions } = await analyzeStl(new Uint8Array(bytes));
    scope.postMessage(
      { id, ok: true, fingerprint, positions, elapsedMs: performance.now() - started },
      [positions.buffer],
    );
  } catch (error) {
    if (error instanceof StlError) {
      scope.postMessage({ id, ok: false, code: error.code, message: error.message });
    } else {
      scope.postMessage({ id, ok: false, code: 'UNKNOWN', message: 'The file could not be read.' });
    }
  }
};
