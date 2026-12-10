import { Conversation } from '../game/Conversation'
import { MechanismPanel } from '../instrument/MechanismPanel'
import { VerdictBlock } from '../instrument/VerdictBlock'
import type { State } from './machine'
import { summaryFor } from './summary'
import type { Gate } from './types'

interface RoundScreenProps {
  state: State
  gate: Gate
  /** The running model, for its research summary. */
  modelId: string | undefined
  onSend: (text: string) => Promise<void>
  onNext: () => void
  onOpenEvidence: () => void
}

/** PRD 8.3: Conversation 58% on the page background, Instrument 42% on a surface panel. */
export function RoundScreen({ state, gate, modelId, onSend, onNext, onOpenEvidence }: RoundScreenProps) {
  const { round, phase, reply, verdict, error, risk, features } = state
  // The server's kind wins over the one the visitor asked for.
  const kind = round?.kind ?? 'hold'
  const summary = summaryFor(modelId)
  return (
    <div className="grid h-full grid-cols-[58fr_42fr]">
      <section className="min-h-0 overflow-y-auto border-r border-line p-12">
        <Conversation
          key={round?.round_id}
          round={round}
          phase={phase}
          reply={reply}
          verdict={verdict}
          error={error}
          summary={summary}
          onSend={onSend}
          onNext={onNext}
        />
      </section>
      <section className="grid min-h-0 grid-rows-[auto_1fr] bg-surface">
        <div className="border-b border-line px-12 py-8">
          <VerdictBlock phase={phase} verdict={verdict} kind={kind} />
        </div>
        <div className="min-h-0 overflow-y-auto px-12 pt-7 pb-4 [scrollbar-width:thin]">
          <MechanismPanel
            gate={gate}
            phase={phase}
            risk={risk}
            features={features}
            outcome={verdict?.outcome ?? null}
            kind={kind}
            summary={summary}
            onOpenEvidence={onOpenEvidence}
          />
        </div>
      </section>
    </div>
  )
}
