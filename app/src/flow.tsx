// The four-step story shown in the top bar: Verify file → Match design →
// License → Receipt. Pages report where the current file and wallet stand.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Icon } from './components/ui.tsx';

export type StepState = 'todo' | 'current' | 'done' | 'failed';

export interface FlowState {
  file: StepState;
  match: StepState;
  license: StepState;
  receipt: StepState;
  /** Link for the receipt step once a license exists. */
  receiptHref: string | null;
}

const INITIAL: FlowState = { file: 'current', match: 'todo', license: 'todo', receipt: 'todo', receiptHref: null };

const FlowContext = createContext<{ flow: FlowState; setFlow: (next: FlowState) => void }>({
  flow: INITIAL,
  setFlow: () => undefined,
});

export function FlowProvider({ children }: { children: ReactNode }) {
  const [flow, set] = useState<FlowState>(INITIAL);
  const setFlow = useCallback((next: FlowState) => {
    set((previous) =>
      previous.file === next.file &&
      previous.match === next.match &&
      previous.license === next.license &&
      previous.receipt === next.receipt &&
      previous.receiptHref === next.receiptHref
        ? previous
        : next,
    );
  }, []);
  const value = useMemo(() => ({ flow, setFlow }), [flow, setFlow]);
  return <FlowContext.Provider value={value}>{children}</FlowContext.Provider>;
}

/** Called by a page with the state it derived for the four steps. */
export function useReportFlow(next: FlowState): void {
  const { setFlow } = useContext(FlowContext);
  const { file, match, license, receipt, receiptHref } = next;
  useEffect(() => {
    setFlow({ file, match, license, receipt, receiptHref });
  }, [setFlow, file, match, license, receipt, receiptHref]);
}

const STEPS: { id: 'file' | 'match' | 'license' | 'receipt'; label: string }[] = [
  { id: 'file', label: 'Verify file' },
  { id: 'match', label: 'Match design' },
  { id: 'license', label: 'License' },
  { id: 'receipt', label: 'Receipt' },
];

const STATE_TEXT: Record<StepState, string> = {
  todo: 'not started',
  current: 'in progress',
  done: 'done',
  failed: 'no result',
};

export function FlowBar() {
  const { flow } = useContext(FlowContext);
  return (
    <ol className="flow" aria-label="Steps">
      {STEPS.map((step, index) => {
        const state = flow[step.id];
        const content = (
          <>
            <span className="flow-mark" aria-hidden="true">
              {state === 'done' ? <Icon name="check" size={12} /> : state === 'failed' ? <Icon name="cross" size={12} /> : index + 1}
            </span>
            <span className="flow-label">{step.label}</span>
            <span className="sr-only"> ({STATE_TEXT[state]})</span>
          </>
        );
        return (
          <li key={step.id} className={`flow-step flow-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            {step.id === 'receipt' && flow.receiptHref ? (
              <a href={flow.receiptHref} className="flow-link">
                {content}
              </a>
            ) : (
              content
            )}
          </li>
        );
      })}
    </ol>
  );
}
