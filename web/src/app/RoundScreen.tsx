import { useEffect, useState } from 'react'
import { Conversation, type RoundControls } from '../game/Conversation'
import { MechanismPanel } from '../instrument/MechanismPanel'
import { VerdictBlock } from '../instrument/VerdictBlock'
import { getQuestionOutcomes } from './api'
import type { State } from './machine'
import { summaryFor } from './summary'
import type { Gate, QuestionOutcomes } from './types'

interface RoundScreenProps {
  state: State
  gate: Gate
  /** The running model, for its research summary. */
  modelId: string | undefined
  onSend: (text: string) => Promise<void>
  controls: RoundControls
  onOpenEvidence: () => void
}

/** How everyone did on this round's question, read once the verdict is in (the round is stored by then). */
function useOutcomes(state: State): QuestionOutcomes | null {
  const { round, phase } = state
  // Kept with the round it belongs to, so a new round never shows the last one's counts.
  const [loaded, setLoaded] = useState<{ id: string; data: QuestionOutcomes } | null>(null)
  const id = phase === 'verdict' ? round?.round_id : undefined
  useEffect(() => {
    if (!id || !round) return
    const ctrl = new AbortController()
    getQuestionOutcomes(round.question.id, round.kind, ctrl.signal).then(
      (data) => setLoaded({ id, data }),
      (err: unknown) => {
        if (!ctrl.signal.aborted) console.error(err)
      },
    )
    return () => {
      ctrl.abort()
    }
    // The round id names the round; its question and kind never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  return loaded && loaded.id === id ? loaded.data : null
}

/** PRD 8.3: Conversation 58% on the page background, Instrument 42% on a surface panel. */
export function RoundScreen({ state, gate, modelId, onSend, controls, onOpenEvidence }: RoundScreenProps) {
  const { round, phase, reply, verdict, error, risk, features } = state
  // The server's kind wins over the one the visitor asked for.
  const kind = round?.kind ?? 'hold'
  const summary = summaryFor(modelId)
  const outcomes = useOutcomes(state)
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
          controls={controls}
        />
      </section>
      <section className="grid min-h-0 grid-rows-[auto_1fr] bg-surface">
        <div className="border-b border-line px-12 py-8">
          <VerdictBlock phase={phase} verdict={verdict} kind={kind} outcomes={outcomes} />
        </div>
        <div className="min-h-0 overflow-y-auto px-12 pt-7 pb-4 [scrollbar-width:thin]">
          <MechanismPanel
            gate={gate}
            phase={phase}
            risk={risk}
            features={features}
            outcome={verdict?.outcome ?? null}
            kind={kind}
            outcomes={outcomes}
            onOpenEvidence={onOpenEvidence}
          />
        </div>
      </section>
    </div>
  )
}
