// Entry page: a file is identified on this device, matched against offers
// registered on Solana Devnet, and the license of a wallet is shown or bought.
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { connection } from '../chain/connection.ts';
import { explainError } from '../chain/errors.ts';
import { findOffers, type OfferAccount } from '../chain/meshproof.ts';
import { HIDDEN_TEST_OFFERS, SAMPLES, type Sample } from '../catalog.ts';
import { LicensePanel } from '../components/LicensePanel.tsx';
import { OfferDetails, modelName } from '../components/OfferDetails.tsx';
import { Address, Badge, Field, Hash, Notice, Spinner, type Tone } from '../components/ui.tsx';
import { Viewer } from '../components/Viewer.tsx';
import { dimensions, fileSize, usdc } from '../format.ts';
import { analyze, assertWithinSizeLimit, type Analysis } from '../geometry/analyze.ts';
import { MAX_FILE_BYTES, MAX_TRIANGLES } from '../geometry/stl.ts';

type FileState =
  | { status: 'loading'; name: string }
  | { status: 'ready'; name: string; sampleId: string | null; analysis: Analysis }
  | { status: 'error'; name: string; message: string };

type MatchKind = 'exact-file' | 'matching-geometry';

interface Candidate {
  offer: OfferAccount;
  kind: MatchKind;
}

type MatchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; candidates: Candidate[] }
  | { status: 'error'; message: string };

const KIND_LABEL: Record<MatchKind, string> = {
  'exact-file': 'Exact file',
  'matching-geometry': 'Matching geometry',
};

function matchBadge(candidates: Candidate[]): { tone: Tone; label: string; text: string } {
  if (candidates.length === 0) {
    return {
      tone: 'bad',
      label: 'No match',
      text: 'No registered design has this file hash or this geometry fingerprint (v1).',
    };
  }
  if (candidates.length > 1) {
    return {
      tone: 'warn',
      label: 'Multiple registrations',
      text: `${candidates.length} registrations match this file. Choose one. MeshProof does not decide which registration is the author’s.`,
    };
  }
  return candidates[0]!.kind === 'exact-file'
    ? { tone: 'good', label: 'Exact file', text: 'Byte for byte the registered file: the SHA-256 hashes are equal.' }
    : {
        tone: 'info',
        label: 'Matching geometry',
        text: 'A different file with compatible geometry v1: the same shape after normalising position, uniform scale and triangle order.',
      };
}

export function VerifyPage() {
  const [file, setFile] = useState<FileState>({ status: 'loading', name: SAMPLES[0]!.fileName });
  const [match, setMatch] = useState<MatchState>({ status: 'idle' });
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const run = useRef(0);

  const identify = useCallback(async (analysis: Analysis, id: number) => {
    setMatch({ status: 'loading' });
    setSelected(null);
    try {
      // Exact hash first, geometry second. Both are read from program accounts.
      const [exact, geometry] = await Promise.all([
        findOffers(connection, 'rawSha256', analysis.fingerprint.rawSha256),
        findOffers(connection, 'geometryDigest', analysis.fingerprint.geometryDigest),
      ]);
      if (id !== run.current) return;
      const seen = new Set<string>();
      const candidates: Candidate[] = [];
      for (const [offers, kind] of [[exact, 'exact-file'], [geometry, 'matching-geometry']] as const) {
        for (const offer of offers) {
          const address = offer.address.toBase58();
          if (seen.has(address) || HIDDEN_TEST_OFFERS.has(address)) continue;
          seen.add(address);
          candidates.push({ offer, kind });
        }
      }
      setMatch({ status: 'ready', candidates });
      // Only a single candidate is selected automatically.
      setSelected(candidates.length === 1 ? candidates[0]!.offer.address.toBase58() : null);
    } catch (error) {
      if (id === run.current) setMatch({ status: 'error', message: explainError(error) });
    }
  }, []);

  const load = useCallback(
    async (name: string, sampleId: string | null, read: () => Promise<ArrayBuffer>, byteLength?: number) => {
      const id = ++run.current;
      setFile({ status: 'loading', name });
      setMatch({ status: 'idle' });
      setSelected(null);
      try {
        if (byteLength !== undefined) assertWithinSizeLimit(byteLength);
        const bytes = await read();
        assertWithinSizeLimit(bytes.byteLength);
        const analysis = await analyze(bytes);
        if (id !== run.current) return;
        setFile({ status: 'ready', name, sampleId, analysis });
        void identify(analysis, id);
      } catch (error) {
        if (id !== run.current) return;
        const message = error instanceof Error ? error.message : 'The file could not be read.';
        setFile({ status: 'error', name, message });
      }
    },
    [identify],
  );

  const loadSample = useCallback(
    (sample: Sample) =>
      load(sample.fileName, sample.id, async () => {
        const response = await fetch(sample.url);
        if (!response.ok) throw new Error('The example file could not be loaded.');
        return response.arrayBuffer();
      }),
    [load],
  );

  const loadLocal = useCallback(
    (local: File) => load(local.name, null, () => local.arrayBuffer(), local.size),
    [load],
  );

  // The entry link opens with an original example ready to explore.
  // `?sample=<id>` opens another example directly.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('sample');
    void loadSample(SAMPLES.find((sample) => sample.id === wanted) ?? SAMPLES[0]!);
  }, [loadSample]);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped) void loadLocal(dropped);
  };

  const analysis = file.status === 'ready' ? file.analysis : null;
  const fingerprint = analysis?.fingerprint ?? null;
  const candidates = match.status === 'ready' ? match.candidates : [];
  const chosen = candidates.find((c) => c.offer.address.toBase58() === selected) ?? null;
  const activeSample = file.status === 'ready' ? file.sampleId : null;

  const viewerDescription = fingerprint
    ? `3D preview of ${file.name}: ${fingerprint.triangleCount} triangles, ${dimensions(fingerprint.bounds.size)} file units.`
    : '3D preview area. No model loaded.';

  return (
    <div className="layout">
      <section
        className={`stage${dragging ? ' stage-dragging' : ''}`}
        aria-label="Model preview"
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <Viewer positions={analysis?.positions ?? null} description={viewerDescription} />

        <div className="stage-top">
          <span className="stage-file">{file.name}</span>
          {fingerprint && (
            <span className="stage-meta">
              {fingerprint.triangleCount.toLocaleString('en-US')} triangles · {dimensions(fingerprint.bounds.size)} file units
            </span>
          )}
        </div>

        {file.status === 'loading' && (
          <div className="stage-message">
            <Spinner label="Reading the file on this device…" />
          </div>
        )}
        {file.status === 'error' && (
          <div className="stage-message">
            <Badge tone="bad">File not accepted</Badge>
            <p>{file.message}</p>
          </div>
        )}
        {dragging && <div className="stage-drop">Drop the STL to identify it</div>}

        <div className="stage-bottom">
          <div className="samples" role="group" aria-label="Example files">
            <span className="samples-label">Examples</span>
            {SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className={`chip${activeSample === sample.id ? ' chip-active' : ''}`}
                aria-pressed={activeSample === sample.id}
                title={sample.description}
                onClick={() => void loadSample(sample)}
              >
                {sample.label}
              </button>
            ))}
          </div>
          <div className="upload">
            <input
              ref={picker}
              type="file"
              accept=".stl,model/stl,application/sla,application/vnd.ms-pki.stl"
              className="sr-only"
              id="stl-input"
              onChange={(event) => {
                const picked = event.target.files?.[0];
                if (picked) void loadLocal(picked);
                event.target.value = '';
              }}
            />
            <button type="button" className="button button-primary" onClick={() => picker.current?.click()}>
              Check your own STL
            </button>
          </div>
        </div>
      </section>

      <aside className="panel" aria-label="Verification">
        <section className="card">
          <header className="card-head">
            <span className="card-step">1</span>
            <h2>File</h2>
          </header>
          {file.status === 'loading' && <Spinner label="Computing fingerprints…" />}
          {file.status === 'error' && (
            <>
              <Notice tone="bad">{file.message}</Notice>
              <p className="hint">
                Accepted: binary or ASCII STL, up to {MAX_FILE_BYTES / (1024 * 1024)} MiB and{' '}
                {MAX_TRIANGLES.toLocaleString('en-US')} triangles.
              </p>
            </>
          )}
          {fingerprint && analysis && (
            <>
              <dl className="fields">
                <Field label="Name">
                  {file.name}
                  {activeSample && <span className="tag">Example</span>}
                </Field>
                <Field label="Format">
                  {fingerprint.format === 'binary' ? 'Binary' : 'ASCII'} STL · {fileSize(fingerprint.byteLength)} ·{' '}
                  {fingerprint.triangleCount.toLocaleString('en-US')} triangles
                </Field>
                <Field label="Size">
                  {dimensions(fingerprint.bounds.size)} <span className="hint">file units (STL stores no unit)</span>
                </Field>
                <Field label="File hash">
                  <Hash value={fingerprint.rawSha256} label="file SHA-256" /> <span className="hint">SHA-256</span>
                </Field>
                <Field label="Geometry">
                  <Hash value={fingerprint.geometryDigest} label="geometry fingerprint" />{' '}
                  <span className="hint">fingerprint v1</span>
                </Field>
              </dl>
              <p className="hint">
                Computed on this device in{' '}
                {analysis.elapsedMs < 1 ? 'under 1' : analysis.elapsedMs < 10 ? analysis.elapsedMs.toFixed(1) : Math.round(analysis.elapsedMs)}{' '}
                ms. The file is not uploaded.
              </p>
            </>
          )}
        </section>

        <section className="card">
          <header className="card-head">
            <span className="card-step">2</span>
            <h2>Registered design</h2>
          </header>
          {match.status === 'idle' && <p className="hint">Waiting for a file.</p>}
          {match.status === 'loading' && <Spinner label="Searching registrations on Solana Devnet…" />}
          {match.status === 'error' && (
            <>
              <Badge tone="bad">Unable to search</Badge>
              <Notice tone="bad">{match.message}</Notice>
              <button
                type="button"
                className="button"
                onClick={() => analysis && void identify(analysis, run.current)}
              >
                Try again
              </button>
            </>
          )}
          {match.status === 'ready' && (
            <>
              <div className="status-line">
                <Badge tone={matchBadge(candidates).tone}>{matchBadge(candidates).label}</Badge>
                {candidates.length === 1 && candidates[0]!.kind === 'matching-geometry' && (
                  <span className="tag">compatible geometry v1</span>
                )}
              </div>
              <p className="explain">{matchBadge(candidates).text}</p>

              {candidates.length === 0 && (
                <p className="hint">
                  Fingerprint v1 covers re-saved, moved, uniformly scaled and re-ordered copies. A rotated, mirrored or
                  re-meshed copy can produce a different fingerprint.
                </p>
              )}

              {candidates.length > 1 && (
                <ul className="choices" aria-label="Matching registrations">
                  {candidates.map(({ offer, kind }) => {
                    const address = offer.address.toBase58();
                    return (
                      <li key={address}>
                        <label className={`choice${selected === address ? ' choice-active' : ''}`}>
                          <input
                            type="radio"
                            name="offer"
                            checked={selected === address}
                            onChange={() => setSelected(address)}
                          />
                          <span>
                            <strong>{modelName(offer.geometryDigest)}</strong> · {usdc(offer.price)} ·{' '}
                            <span className="tag">{KIND_LABEL[kind]}</span>
                            <br />
                            <span className="hint">
                              Declared by <Address value={offer.issuer.toBase58()} /> · offer <code>{offer.offerId}</code>
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}

              {chosen && <OfferDetails offer={chosen.offer} />}
              {candidates.length > 0 && (
                <p className="hint">
                  A registration shows which wallet declared this design and when. It is not proof of authorship.
                </p>
              )}
            </>
          )}
        </section>

        <section className="card">
          <header className="card-head">
            <span className="card-step">3</span>
            <h2>License</h2>
          </header>
          {chosen ? (
            <LicensePanel key={chosen.offer.address.toBase58()} offer={chosen.offer} />
          ) : (
            <p className="hint">
              {match.status === 'ready' && candidates.length > 1
                ? 'Choose a registration above to see its license.'
                : match.status === 'ready' && candidates.length === 0
                  ? 'There is no registered design to license for this file.'
                  : 'The license of a wallet appears here once the file is identified.'}
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}
