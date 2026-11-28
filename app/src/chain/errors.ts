// Turns wallet, RPC and program failures into text a person can act on.
import idl from '../idl/meshproof.json';

/** An error whose message is already written for the user. */
export class UserFacingError extends Error {
  readonly signature: string | undefined;

  constructor(message: string, signature?: string) {
    super(message);
    this.name = 'UserFacingError';
    this.signature = signature;
  }
}

const PROGRAM_ERRORS = new Map<number, string>(
  (idl.errors as { code: number; msg?: string; name: string }[]).map((e) => [e.code, e.msg ?? e.name]),
);

function programErrorFrom(text: string): string | null {
  const hex = /custom program error: 0x([0-9a-f]+)/i.exec(text);
  const json = /"Custom":\s*(\d+)/.exec(text);
  const code = hex ? parseInt(hex[1]!, 16) : json ? Number(json[1]) : null;
  if (code === null) return null;
  return PROGRAM_ERRORS.get(code) ?? null;
}

export function explainError(error: unknown): string {
  if (error instanceof UserFacingError) return error.message;

  const parts: string[] = [];
  if (error instanceof Error) {
    parts.push(error.message);
    const logs = (error as Error & { logs?: unknown }).logs;
    if (Array.isArray(logs)) parts.push(logs.join('\n'));
  } else if (typeof error === 'string') {
    parts.push(error);
  } else {
    try {
      parts.push(JSON.stringify(error));
    } catch {
      parts.push(String(error));
    }
  }
  const text = parts.join('\n');

  if (/reject|denied|declin|cancel|dismiss/i.test(text)) {
    return 'The request was declined in the wallet. Nothing was sent.';
  }
  const fromProgram = programErrorFrom(text);
  if (fromProgram) return `The program refused the transaction: ${fromProgram}.`;
  if (/insufficient lamports|insufficient funds for (fee|rent)|Attempt to debit an account/i.test(text)) {
    return 'This wallet does not have enough Devnet SOL to pay for the transaction.';
  }
  if (/blockhash not found|block height exceeded|expired/i.test(text)) {
    return 'The transaction expired before it was confirmed. Check the current state before trying again.';
  }
  if (/failed to fetch|networkerror|network request failed|429|timed? ?out/i.test(text)) {
    return 'The Solana Devnet RPC did not answer. Nothing can be confirmed right now; try again in a moment.';
  }
  const first = (parts[0] ?? '').split('\n')[0]!.trim();
  return first.length > 0 ? first.slice(0, 220) : 'Something went wrong.';
}
