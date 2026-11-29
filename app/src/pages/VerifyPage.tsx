// Entry page. One file is identified on this device, matched against offers
// registered on Solana Devnet, and the license of a wallet is shown or bought.
//
//   left:  demo files, 3D preview, and the comparison that identified the file
//   right: FILE → MATCH → LICENSE, with details one click away
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { HIDDEN_TEST_OFFERS, KNOWN_MODELS, SAMPLES, type Sample } from '../catalog.ts';
import { connection } from '../chain/connection.ts';
import { explainError } from '../chain/errors.ts';
import { findOffers, type OfferAccount } from '../chain/meshproof.ts';
import { LicenseCard, type LicenseStanding } from '../components/LicenseCard.tsx';
import { ProofStrip, type MatchKind } from '../components/ProofStrip.tsx';
import { TermsLine, modelName, useTermsCheck } from '../components/terms.tsx';
import {
  Address,
  Badge,
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
  Field,
  Hash,
  Icon,
  Kicker,
  Notice,
  Spinner,
  useDisclosure,
  type IconName,
  type Tone,
} from '../components/ui.tsx';
import { Viewer } from '../components/Viewer.tsx';
import { useReportFlow, type StepState } from '../flow.tsx';
import { dateTime, dimensions, fileSize, usdc } from '../format.ts';
import { analyze, assertWithinSizeLimit, type Analysis } from '../geometry/analyze.ts';
import { MAX_FILE_BYTES, MAX_TRIANGLES } from '../geometry/stl.ts';

type FileState =
  | { status: 'loading'; name: string; sampleId: string | null }
  | { status: 'ready'; name: string; sampleId: string | null; analysis: Analysis }
  | { status: 'error'; name: string; sampleId: string | null; message: string };

interface Candidate {
  offer: OfferAccount;
  kind: MatchKind;
}

type MatchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; candidates: Candidate[] }
  | { status: 'error'; message: string };

type Verdict = 'exact-file' | 'matching-geometry' | 'multiple' | 'no-match';

const VERDICT: Record<Verdict, { tone: Tone; icon: IconName; label: string }> = {
  'exact-file': { tone: 'good', icon: 'check', label: 'Exact file' },
  'matching-geometry': { tone: 'info', icon: 'approx', label: 'Matching geometry' },
  multiple: { tone: 'warn', icon: 'alert', label: 'Multiple registrations' },
  'no-match': { tone: 'bad', icon: 'cross', label: 'No match' },
};

const KIND_LABEL: Record<MatchKind, string> = {
  'exact-file': 'Exact file',
  'matching-geometry': 'Matching geometry',
};

function verdictOf(candidates: Candidate[]): Verdict {
  if (candidates.length === 0) return 'no-match';
  if (candidates.length > 1) return 'multiple';
  return candidates[0]!.kind;
}

function verdictText(verdict: Verdict, count: number): string {
  switch (verdict) {
    case 'exact-file':
      return 'This is the registered file, byte for byte.';
    case 'matching-geometry':
      return 'A different file with the same registered shape, so the design’s license still applies.';
    case 'multiple':
      return `${count} registrations match this file. Choose one. MeshProof does not decide who the author is.`;
    case 'no-match':
      return 'No registered design has this file hash or geometry fingerprint.';
  }
}

function RegistrationDetails({ offer }: { offer: OfferAccount }) {
  const check = useTermsCheck(offer.termsHash);
  const model = KNOWN_MODELS[offer.geometryDigest];
  return (
    <>
      <dl className="fields">
        <Field label="Declared by">
          <Address value={offer.issuer.toBase58()} edge={8} copy />
        </Field>
        <Field label="Registered">{dateTime(offer.createdAt)}</Field>
        <Field label="Offer">
          <code>{offer.offerId}</code> <Address value={offer.address.toBase58()} edge={6} copy />
        </Field>
        <Field label="Price">{usdc(offer.price)} (test USDC, Devnet)</Field>
        <Field label="File hash">
          <Hash value={offer.rawSha256} label="registered file SHA-256" />
        </Field>
        <Field label="Geometry">
          <Hash value={offer.geometryDigest} label="registered geometry fingerprint" /> <span className="muted">v{offer.geometryVersion}</span>
        </Field>
        <Field label="Terms">
          <TermsLine offer={offer} check={check} />
        </Field>
      </dl>
      <p className="hint">
        {model ? `${model.note} ` : ''}A registration shows which wallet declared this design and when. It is not proof of authorship.
      </p>
    </>
  );
}

export function VerifyPage() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const [file, setFile] = useState<FileState>({ status: 'loading', name: SAMPLES[0]!.fileName, sampleId: SAMPLES[0]!.id });
  const [match, setMatch] = useState<MatchState>({ status: 'idle' });
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [seen, setSeen] = useState<Record<string, Verdict>>({});
  const [license, setLicense] = useState<{ standing: LicenseStanding; receipt: string | null }>({ standing: 'unknown', receipt: null });
  const picker = useRef<HTMLInputElement>(null);
  const run = useRef(0);
  const fileDetails = useDisclosure();
  const matchDetails = useDisclosure();

  const identify = useCallback(async (analysis: Analysis, id: number, sampleId: string | null) => {
    setMatch({ status: 'loading' });
    setSelected(null);
    try {
      // Exact hash first, geometry second. Both are read from program accounts.
      const [exact, geometry] = await Promise.all([
        findOffers(connection, 'rawSha256', analysis.fingerprint.rawSha256),
        findOffers(connection, 'geometryDigest', analysis.fingerprint.geometryDigest),
      ]);
      if (id !== run.current) return;
      const known = new Set<string>();
      const candidates: Candidate[] = [];
      for (const [offers, kind] of [[exact, 'exact-file'], [geometry, 'matching-geometry']] as const) {
        for (const offer of offers) {
          const address = offer.address.toBase58();
          if (known.has(address) || HIDDEN_TEST_OFFERS.has(address)) continue;
          known.add(address);
          candidates.push({ offer, kind });
        }
      }
      setMatch({ status: 'ready', candidates });
      // Only a single candidate is selected automatically.
      setSelected(candidates.length === 1 ? candidates[0]!.offer.address.toBase58() : null);
      if (sampleId) setSeen((previous) => ({ ...previous, [sampleId]: verdictOf(candidates) }));
    } catch (error) {
      if (id === run.current) setMatch({ status: 'error', message: explainError(error) });
    }
  }, []);

  const load = useCallback(
    async (name: string, sampleId: string | null, read: () => Promise<ArrayBuffer>, byteLength?: number) => {
      const id = ++run.current;
      setFile({ status: 'loading', name, sampleId });
      setMatch({ status: 'idle' });
      setSelected(null);
      setLicense({ standing: 'unknown', receipt: null });
      try {
        if (byteLength !== undefined) assertWithinSizeLimit(byteLength);
        const bytes = await read();
        assertWithinSizeLimit(bytes.byteLength);
        const analysis = await analyze(bytes);
        if (id !== run.current) return;
        setFile({ status: 'ready', name, sampleId, analysis });
        void identify(analysis, id, sampleId);
      } catch (error) {
        if (id !== run.current) return;
        const message = error instanceof Error ? error.message : 'The file could not be read.';
        setFile({ status: 'error', name, sampleId, message });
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

  const loadLocal = useCallback((local: File) => load(local.name, null, () => local.arrayBuffer(), local.size), [load]);

  // The entry link opens with an original example ready to explore.
  // `?sample=<id>` opens another example directly.
  useEffect(() => {
    const wanted = params.get('sample');
    void loadSample(SAMPLES.find((sample) => sample.id === wanted) ?? SAMPLES[0]!);
  }, [loadSample, params]);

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
  const reference = chosen ?? candidates[0] ?? null;
  const verdict = match.status === 'ready' ? verdictOf(candidates) : null;
  const sample = SAMPLES.find((s) => s.id === file.sampleId) ?? null;
  const designName = reference ? modelName(reference.offer.geometryDigest) : null;
  const onStanding = useCallback((standing: LicenseStanding, receipt: string | null) => setLicense({ standing, receipt }), []);

  const fileStep: StepState = file.status === 'ready' ? 'done' : file.status === 'error' ? 'failed' : 'current';
  const matchStep: StepState =
    file.status !== 'ready'
      ? 'todo'
      : match.status === 'ready'
        ? candidates.length === 0
          ? 'failed'
          : chosen
            ? 'done'
            : 'current'
        : match.status === 'error'
          ? 'failed'
          : 'current';
  const licenseStep: StepState = !chosen ? 'todo' : license.standing === 'active' ? 'done' : 'current';
  useReportFlow({
    file: fileStep,
    match: matchStep,
    license: licenseStep,
    receipt: license.standing === 'active' ? 'current' : 'todo',
    receiptHref: license.standing === 'active' ? license.receipt : null,
  });

  const viewerDescription = fingerprint
    ? `3D preview of ${file.name}: ${fingerprint.triangleCount} triangles, ${dimensions(fingerprint.bounds.size)} file units.`
    : '3D preview area. No model loaded.';
  const stageTone: Tone = verdict ? VERDICT[verdict].tone : 'neutral';

  return (
    <div
      className="workspace"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <section className="bench" aria-label="File and preview">
        <header className="intro">
          <h1>Verify a 3D model. License it on-chain.</h1>
          <p>Drop a 3D print file. Match it to a registered design and verify who can sell physical prints.</p>
        </header>

        <div className="samples" role="group" aria-label="Demo files">
          {SAMPLES.map((item, index) => {
            const active = file.sampleId === item.id;
            const result = seen[item.id];
            return (
              <button
                key={item.id}
                type="button"
                className={`sample${active ? ' sample-active' : ''}`}
                aria-pressed={active}
                onClick={() => void loadSample(item)}
              >
                <span className="sample-index" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="sample-text">
                  <strong>{item.label}</strong>
                  <span>{item.caption}</span>
                </span>
                {result && (
                  <span className={`sample-result tone-${VERDICT[result].tone}`} title={VERDICT[result].label}>
                    <Icon name={VERDICT[result].icon} size={13} />
                    <span className="sr-only">Result: {VERDICT[result].label}</span>
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            className={`sample sample-upload${file.sampleId === null ? ' sample-active' : ''}`}
            onClick={() => picker.current?.click()}
          >
            <span className="sample-index" aria-hidden="true">
              <Icon name="upload" size={15} />
            </span>
            <span className="sample-text">
              <strong>Check your own STL</strong>
              <span>{file.sampleId === null ? file.name : 'Drop or browse'}</span>
            </span>
          </button>
          <input
            ref={picker}
            type="file"
            accept=".stl,model/stl,application/sla,application/vnd.ms-pki.stl"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose an STL file"
            onChange={(event) => {
              const picked = event.target.files?.[0];
              if (picked) void loadLocal(picked);
              event.target.value = '';
            }}
          />
        </div>

        <div className={`stage tone-${stageTone}${dragging ? ' stage-dragging' : ''}`}>
          <Viewer positions={analysis?.positions ?? null} description={viewerDescription} />

          <div className="stage-top">
            <span className="stage-file">
              <Icon name="file" size={13} />
              {file.name}
            </span>
            <span className="stage-verdict" aria-live="polite">
              {verdict ? (
                <Badge tone={VERDICT[verdict].tone} icon={VERDICT[verdict].icon} size="lg">
                  {VERDICT[verdict].label}
                </Badge>
              ) : file.status === 'ready' && match.status !== 'error' ? (
                <span className="stage-pending">
                  <span className="spinner-dot" aria-hidden="true" />
                  Matching…
                </span>
              ) : null}
            </span>
          </div>

          {file.status === 'loading' && (
            <div className="stage-message">
              <Spinner label="Reading the file on this device…" />
            </div>
          )}
          {file.status === 'error' && (
            <div className="stage-message">
              <Badge tone="bad" size="lg">
                File not accepted
              </Badge>
              <p>{file.message}</p>
            </div>
          )}

          {fingerprint && (
            <div className="stage-bottom">
              <span className="stage-specs">
                <span>{fingerprint.triangleCount.toLocaleString('en-US')} triangles</span>
                <span>{dimensions(fingerprint.bounds.size)} file units</span>
                <span>{fingerprint.format === 'binary' ? 'binary' : 'ASCII'} STL</span>
              </span>
            </div>
          )}
          {dragging && <div className="stage-drop">Drop the STL to identify it</div>}
        </div>

        <ProofStrip
          status={file.status === 'ready' ? match.status : 'idle'}
          fingerprint={fingerprint}
          reference={reference?.offer ?? null}
          kind={reference?.kind ?? null}
          candidateCount={candidates.length}
          designName={designName}
          note={sample && (verdict === 'no-match' || verdict === 'matching-geometry') ? sample.note : null}
        />
      </section>

      <aside className="inspector" aria-label="Verification">
        <section className="card file-card" aria-label="File">
          <header className="card-top">
            <span className="card-top-left">
              <Kicker>File</Kicker>
              {sample && <span className="tag">Example</span>}
            </span>
            {fingerprint && <DisclosureButton state={fileDetails}>Hashes</DisclosureButton>}
          </header>
          {file.status === 'loading' && <Spinner label="Computing fingerprints…" />}
          {file.status === 'error' && (
            <>
              <Notice tone="bad">{file.message}</Notice>
              <p className="hint">
                Accepted: binary or ASCII STL, up to {MAX_FILE_BYTES / (1024 * 1024)} MiB and {MAX_TRIANGLES.toLocaleString('en-US')} triangles.
              </p>
            </>
          )}
          {fingerprint && analysis && (
            <>
              <div className="file-row">
                <p className="file-name">{file.name}</p>
                <p className="file-meta">
                  {fingerprint.format === 'binary' ? 'Binary' : 'ASCII'} STL · {fileSize(fingerprint.byteLength)}
                </p>
              </div>
              <p className="file-local">
                <Icon name="lock" size={14} />
                Analyzed locally in your browser · never uploaded
              </p>
              <DisclosurePanel state={fileDetails}>
                <dl className="fields">
                  <Field label="File hash">
                    <Hash value={fingerprint.rawSha256} label="file SHA-256" /> <span className="muted">SHA-256</span>
                  </Field>
                  <Field label="Geometry">
                    <Hash value={fingerprint.geometryDigest} label="geometry fingerprint" /> <span className="muted">fingerprint v1</span>
                  </Field>
                  <Field label="Mesh">
                    {fingerprint.triangleCount.toLocaleString('en-US')} triangles · {dimensions(fingerprint.bounds.size)}{' '}
                    <span className="muted">file units (STL stores no unit)</span>
                  </Field>
                  <Field label="Computed">
                    on this device, in{' '}
                    {analysis.elapsedMs < 1 ? 'under 1' : analysis.elapsedMs < 10 ? analysis.elapsedMs.toFixed(1) : Math.round(analysis.elapsedMs)} ms
                  </Field>
                </dl>
              </DisclosurePanel>
            </>
          )}
        </section>

        <section className={`card match-card tone-${stageTone}`} aria-label="Match">
          <header className="card-top">
            <Kicker>Match</Kicker>
            {match.status === 'ready' && candidates.length === 1 && <span className="tag">Solana Devnet registry</span>}
          </header>
          {match.status === 'idle' && <p className="hint">Waiting for a file.</p>}
          {match.status === 'loading' && <Spinner label="Searching registrations on Solana Devnet…" />}
          {match.status === 'error' && (
            <div className="stack">
              <Badge tone="bad">Unable to search</Badge>
              <Notice tone="bad">{match.message}</Notice>
              <button type="button" className="button" onClick={() => analysis && void identify(analysis, run.current, file.sampleId)}>
                Try again
              </button>
            </div>
          )}
          {match.status === 'ready' && verdict && (
            <>
              <div className="verdict">
                <span className="verdict-icon" aria-hidden="true">
                  <Icon name={VERDICT[verdict].icon} size={22} />
                </span>
                <div>
                  <h3>{VERDICT[verdict].label}</h3>
                  <p>{verdictText(verdict, candidates.length)}</p>
                </div>
              </div>

              {verdict === 'no-match' && (
                <Disclosure summary="What fingerprint v1 covers">
                  <p className="hint">
                    Re-saved, moved, uniformly scaled and re-ordered copies keep the same fingerprint. A rotated, mirrored or
                    re-meshed copy can produce a different one.
                  </p>
                </Disclosure>
              )}

              {candidates.length > 1 && (
                <ul className="choices" aria-label="Matching registrations">
                  {candidates.map(({ offer, kind }) => {
                    const address = offer.address.toBase58();
                    return (
                      <li key={address}>
                        <label className={`choice${selected === address ? ' choice-active' : ''}`}>
                          <input type="radio" name="offer" checked={selected === address} onChange={() => setSelected(address)} />
                          <span>
                            <strong>{modelName(offer.geometryDigest)}</strong> · {usdc(offer.price)} <span className="tag">{KIND_LABEL[kind]}</span>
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

              {chosen && (
                <>
                  <div className="design">
                    <span className="design-icon" aria-hidden="true">
                      <Icon name="cube" size={19} />
                    </span>
                    <div className="design-text">
                      <p className="design-name">{modelName(chosen.offer.geometryDigest)}</p>
                      <p className="design-by">
                        Declared by <Address value={chosen.offer.issuer.toBase58()} edge={4} />
                      </p>
                    </div>
                    <DisclosureButton state={matchDetails}>Details</DisclosureButton>
                  </div>
                  <DisclosurePanel state={matchDetails}>
                    <RegistrationDetails offer={chosen.offer} />
                  </DisclosurePanel>
                </>
              )}
            </>
          )}
        </section>

        {chosen ? (
          <LicenseCard
            key={chosen.offer.address.toBase58()}
            offer={chosen.offer}
            designName={modelName(chosen.offer.geometryDigest)}
            initialLookup={params.get('wallet') ?? ''}
            onStanding={onStanding}
          />
        ) : (
          <section className="card license-card license-none" aria-label="License">
            <header className="card-top">
              <Kicker>License</Kicker>
              {verdict === 'no-match' && (
                <Badge tone="neutral" icon="minus">
                  No license available
                </Badge>
              )}
            </header>
            {verdict === 'no-match' ? (
              <>
                <h3>No license for this model</h3>
                <p className="license-none-text">
                  It is not a registered design, so there is nothing to check or buy. A license covers one registered design
                  version; an altered model needs its own registration.
                </p>
                <div className="actions">
                  <button type="button" className="button button-quiet button-small" onClick={() => void loadSample(SAMPLES[0]!)}>
                    Open the registered file
                  </button>
                  <button type="button" className="button button-quiet button-small" onClick={() => void loadSample(SAMPLES[1]!)}>
                    Open the re-exported copy
                  </button>
                </div>
              </>
            ) : (
              <p className="license-none-text">
                {verdict === 'multiple'
                  ? 'Choose a registration above to see its license.'
                  : 'The license appears here once the file is matched to a registered design.'}
              </p>
            )}
          </section>
        )}
      </aside>
    </div>
  );
}
