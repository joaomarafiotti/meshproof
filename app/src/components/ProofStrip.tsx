// The comparison that identifies a file, shown as one line of reasoning:
//   file hash  +  geometry fingerprint  =  result
// A re-exported copy changes the first and keeps the second. That difference
// is what MeshProof adds over a plain hash check.
import type { ReactNode } from 'react';
import type { OfferAccount } from '../chain/meshproof.ts';
import { shortHash } from '../format.ts';
import type { StlFingerprint } from '../geometry/fingerprint.ts';
import { Icon, type IconName, type Tone } from './ui.tsx';

export type MatchKind = 'exact-file' | 'matching-geometry';

export type ProofStatus = 'idle' | 'loading' | 'ready' | 'error';

interface Props {
  status: ProofStatus;
  fingerprint: StlFingerprint | null;
  /** The registration this file is compared with, when one matched. */
  reference: OfferAccount | null;
  kind: MatchKind | null;
  candidateCount: number;
  designName: string | null;
  /** Context for an example file, in plain words. */
  note: string | null;
}

interface CellView {
  tone: Tone;
  icon: IconName;
  word: string;
}

function Cell({
  title,
  tech,
  view,
  mine,
  registered,
}: {
  title: string;
  tech: string;
  view: CellView | null;
  mine: string | null;
  registered: string | null;
}) {
  return (
    <div className={`proof-cell${view ? ` tone-${view.tone}` : ''}`}>
      <p className="proof-title">
        {title} <span className="proof-tech">{tech}</span>
      </p>
      <p className="proof-state">
        {view ? (
          <>
            <Icon name={view.icon} size={17} />
            {view.word}
          </>
        ) : (
          <span className="proof-placeholder">…</span>
        )}
      </p>
      <dl className="proof-values">
        <div>
          <dt>this file</dt>
          <dd>{mine ? <code title={mine}>{shortHash(mine, 8)}</code> : <span className="skeleton" />}</dd>
        </div>
        <div>
          <dt>registered</dt>
          <dd>
            {registered ? (
              <code title={registered}>{shortHash(registered, 8)}</code>
            ) : view ? (
              <span className="proof-none">no registration</span>
            ) : (
              <span className="skeleton" />
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function ProofStrip({ status, fingerprint, reference, kind, candidateCount, designName, note }: Props) {
  const ready = status === 'ready' && fingerprint !== null;
  const matched = ready && reference !== null && kind !== null;

  const hashView: CellView | null = !ready
    ? null
    : matched
      ? kind === 'exact-file'
        ? { tone: 'good', icon: 'equal', word: 'Identical' }
        : { tone: 'warn', icon: 'notEqual', word: 'Changed' }
      : { tone: 'bad', icon: 'cross', word: 'Not registered' };

  const geometryView: CellView | null = !ready
    ? null
    : matched
      ? kind === 'exact-file'
        ? { tone: 'good', icon: 'equal', word: 'Identical' }
        : { tone: 'info', icon: 'equal', word: 'Matched' }
      : { tone: 'bad', icon: 'cross', word: 'Not registered' };

  const design = <span className="nowrap">{designName ?? 'the registered design'}</span>;
  const result: { tone: Tone; icon: IconName; title: string; text: ReactNode } = !fingerprint
    ? { tone: 'neutral', icon: 'minus', title: 'Waiting for a file', text: 'Both values are computed on this device.' }
    : status === 'loading' || status === 'idle'
      ? { tone: 'neutral', icon: 'pending', title: 'Comparing…', text: 'Reading registrations from Solana Devnet.' }
      : status === 'error'
        ? { tone: 'bad', icon: 'alert', title: 'Comparison unavailable', text: 'Solana Devnet did not answer. Nothing is shown as matched.' }
        : !matched
          ? {
              tone: 'bad',
              icon: 'cross',
              title: 'No registered design',
              text: note ? `${note} No license exists for it.` : 'Neither value is registered. No license exists for this model.',
            }
          : candidateCount > 1
            ? {
                tone: 'warn',
                icon: 'alert',
                title: `${candidateCount} registrations match`,
                text: 'Choose one on the right. MeshProof does not decide who the author is.',
              }
            : kind === 'exact-file'
              ? {
                  tone: 'good',
                  icon: 'check',
                  title: 'Exact registered file',
                  text: <>Byte for byte the file the designer registered for {design}.</>,
                }
              : {
                  tone: 'info',
                  icon: 'approx',
                  title: 'Same registered geometry',
                  text: (
                    <>
                      {note ?? 'A different file with the same shape.'} It is still {design}, so its license applies.
                    </>
                  ),
                };

  return (
    <section className="proof" aria-label="How this file was matched" aria-live="polite">
      <Cell
        title="File hash"
        tech="SHA-256"
        view={hashView}
        mine={fingerprint?.rawSha256 ?? null}
        registered={matched ? reference.rawSha256 : null}
      />
      <span className="proof-op" aria-hidden="true">
        <Icon name="plus" size={18} />
      </span>
      <Cell
        title="Geometry fingerprint"
        tech="v1"
        view={geometryView}
        mine={fingerprint?.geometryDigest ?? null}
        registered={matched ? reference.geometryDigest : null}
      />
      <span className="proof-op" aria-hidden="true">
        <Icon name="equal" size={18} />
      </span>
      <div className={`proof-result tone-${result.tone}`}>
        <p className="proof-title">Result</p>
        <p className="proof-verdict">
          <Icon name={result.icon} size={18} />
          {result.title}
        </p>
        <p className="proof-text">{result.text}</p>
      </div>
    </section>
  );
}
