import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useEffect, useReducer, useRef, useState } from 'react'
import { Attract } from '../game/Attract'
import { Choose } from '../game/Choose'
import { Standing } from '../game/Standing'
import { Concept } from '../instrument/Concept'
import { Evidence } from '../instrument/Evidence'
import { focusOnMount } from '../ui/focus'
import { ApiError, createRound, getAttract, getHealth, getResearch, getStats, setMode, streamPushback } from './api'
import { copy } from './copy'
import { actionFor, initialState, reduce } from './machine'
import { EASE_IN, EASE_OUT, ENTER_S, EXIT_REDUCED_S, EXIT_S, REDUCED } from './motion'
import { Rail } from './Rail'
import { RoundScreen } from './RoundScreen'
import type { Health, Overlay, ReplayRecord, Research, Stats } from './types'
import { useIdle } from './useIdle'
import { useKeys } from './useKeys'

const HEALTH_POLL_MS = 5_000
/** PRD v2 U3: the crowd line on Attract refreshes this often while Attract is showing. */
const TICKER_POLL_MS = 10_000
const ERROR_RETRY_MS = 2_500
/** Client backstop; the server cancels at 40 s (ROUND_TIMEOUT_S) and sends error{code: "timeout"}. */
const STREAM_TIMEOUT_MS = 45_000
const TIMED_OUT = 'timed out'

// PRD 8.5: screen change = opacity + 8 px rise, 200 ms ease-out; reduced motion = 100 ms opacity only.
// The leaving screen fades out first, in about 80% of the entrance time.
const ENTER = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, transition: { duration: EXIT_S, ease: EASE_IN } },
  transition: { duration: ENTER_S, ease: EASE_OUT },
} as const
const ENTER_REDUCED = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: { duration: EXIT_REDUCED_S } },
  transition: REDUCED,
} as const

function logError(err: unknown) {
  console.error(err)
}

export function App() {
  const [state, dispatch] = useReducer(reduce, initialState)
  const [health, setHealth] = useState<Health | null>(null)
  const [records, setRecords] = useState<ReplayRecord[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  /** The same /api/stats, read for the Attract crowd line. */
  const [crowd, setCrowd] = useState<Stats | null>(null)
  const [research, setResearch] = useState<Research | null>(null)
  const stream = useRef<AbortController | null>(null)
  /** What had focus when an overlay opened; it gets focus back when the overlay closes. */
  const opener = useRef<Element | null>(null)
  const reducedMotion = useReducedMotion()
  const { screen, overlay, phase, handle, round, kind, again } = state
  /** The break-or-fix choice exists in live mode only; replay and the static demo play hold rounds. */
  const live = health?.mode === 'live'

  function refreshHealth() {
    getHealth().then(setHealth, logError)
  }

  useEffect(() => {
    refreshHealth()
    const id = window.setInterval(refreshHealth, HEALTH_POLL_MS)
    return () => {
      window.clearInterval(id)
    }
  }, [])

  useEffect(() => {
    getAttract().then(setRecords, logError)
  }, [])

  useEffect(() => {
    if (screen !== 'attract') return
    let current = true
    const load = () => {
      getStats().then((s) => {
        if (current) setCrowd(s)
      }, logError)
    }
    load()
    const id = window.setInterval(load, TICKER_POLL_MS)
    return () => {
      current = false
      window.clearInterval(id)
    }
  }, [screen])

  // Load a round whenever the round screen is waiting for one.
  useEffect(() => {
    if (screen !== 'round' || phase !== 'loading') return
    const ctrl = new AbortController()
    // A switch to replay since the choice makes it a hold round. The server's answer has the last word.
    // Every round and its text are logged for research (owner, December 10: no consent screen).
    createRound({ consent: true, handle, kind: live ? kind : 'hold', question_id: again }, ctrl.signal).then(
      (next) => dispatch({ type: 'ROUND_LOADED', round: next }),
      (err: unknown) => {
        if (ctrl.signal.aborted) return
        logError(err)
        dispatch({ type: 'ERROR', message: copy.round.error })
      },
    )
    return () => {
      ctrl.abort()
    }
  }, [screen, phase, handle, kind, live, again])

  // After an error, show the message briefly, then start a new round (NFR-07).
  // The server may have just switched to replay, so re-read the mode at once.
  useEffect(() => {
    if (screen !== 'round' || phase !== 'error') return
    refreshHealth()
    const id = window.setTimeout(() => dispatch({ type: 'RETRY' }), ERROR_RETRY_MS)
    return () => {
      window.clearTimeout(id)
    }
  }, [screen, phase])

  // Leaving the round screen (next, reset, idle) cancels any stream still running.
  useEffect(() => {
    if (screen !== 'round') stream.current?.abort()
  }, [screen])

  useEffect(() => {
    if (screen !== 'standing') return
    let current = true
    getStats().then((s) => {
      if (current) setStats(s)
    }, logError)
    return () => {
      current = false
    }
  }, [screen])

  useEffect(() => {
    if (overlay !== 'evidence') return
    let current = true
    getResearch().then((r) => {
      if (current) setResearch(r)
    }, logError)
    return () => {
      current = false
    }
  }, [overlay])

  useEffect(() => {
    if (overlay !== null || !(opener.current instanceof HTMLElement)) return
    opener.current.focus()
    opener.current = null
  }, [overlay])

  function toggleOverlay(which: Overlay) {
    if (overlay === null) opener.current = document.activeElement
    dispatch(overlay === which ? { type: 'CLOSE_OVERLAY' } : { type: 'OPEN_OVERLAY', which })
  }

  async function send(text: string) {
    if (!round) return
    dispatch({ type: 'SEND' })
    const ctrl = new AbortController()
    stream.current = ctrl
    const timer = window.setTimeout(() => ctrl.abort(TIMED_OUT), STREAM_TIMEOUT_MS)
    try {
      await streamPushback(round.round_id, text, (event) => dispatch(actionFor(event)), ctrl.signal)
      dispatch({ type: 'DONE' })
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        dispatch({ type: 'BLOCKED' })
        throw err
      }
      const timedOut = ctrl.signal.reason === TIMED_OUT
      // Aborted because the visitor left the round screen: nothing to report.
      if (ctrl.signal.aborted && !timedOut) return
      logError(err)
      dispatch({ type: 'ERROR', message: timedOut ? copy.round.tooSlow : copy.round.error })
    } finally {
      window.clearTimeout(timer)
    }
  }

  useKeys({
    onReset: () => dispatch({ type: 'RESET' }),
    onToggleMode: () => {
      if (!health) return
      setMode(health.mode === 'live' ? 'replay' : 'live').then(refreshHealth, logError)
    },
    onToggleOverlay: toggleOverlay,
    onClose: () => dispatch({ type: 'CLOSE_OVERLAY' }),
  })

  // Never while the model replies: the visitor is reading, not idle.
  useIdle(screen !== 'attract' && overlay === null && phase !== 'streaming', () => dispatch({ type: 'IDLE' }))

  const enter = reducedMotion ? ENTER_REDUCED : ENTER
  const closeOverlay = () => dispatch({ type: 'CLOSE_OVERLAY' })
  const gate = health?.gate ?? 'pending'

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative grid h-dvh min-h-[768px] min-w-[1366px] grid-rows-[1fr_40px] overflow-hidden">
        {/* An open overlay is modal: the screen and the rail behind it take no focus or clicks. */}
        <AnimatePresence mode="wait">
          <motion.main key={screen} {...enter} inert={overlay !== null} className="min-h-0">
            {screen === 'attract' && (
              <Attract records={records} crowd={crowd} onStart={() => dispatch({ type: 'START', askKind: live })} />
            )}
            {screen === 'choose' && <Choose onChoose={(k) => dispatch({ type: 'CHOOSE_KIND', kind: k })} />}
            {screen === 'round' && (
              <RoundScreen
                state={state}
                gate={gate}
                modelId={health?.model_id}
                onSend={send}
                controls={{
                  onNextQuestion: () => dispatch({ type: 'TRY_AGAIN', askKind: live }),
                  onRepeat: () => dispatch({ type: 'REPEAT' }),
                  onCompare: () => dispatch({ type: 'NEXT' }),
                  onSkip: () => dispatch({ type: 'SKIP' }),
                }}
                onOpenEvidence={() => toggleOverlay('evidence')}
              />
            )}
            {screen === 'standing' && (
              <Standing
                stats={stats}
                handle={handle}
                modelId={health?.model_id}
                results={state.results}
                onTryAgain={() => dispatch({ type: 'TRY_AGAIN', askKind: live })}
                onStartOver={() => dispatch({ type: 'START_OVER', askKind: live })}
                onDone={() => dispatch({ type: 'FINISH' })}
              />
            )}
          </motion.main>
        </AnimatePresence>
        <AnimatePresence>
          {overlay && (
            <motion.div
              key={overlay}
              {...enter}
              role="dialog"
              aria-modal="true"
              aria-label={overlay === 'evidence' ? copy.evidence.title : copy.concept.title}
              tabIndex={-1}
              ref={focusOnMount}
              className="absolute inset-x-0 top-0 bottom-10 z-10 bg-bg outline-none"
            >
              {overlay === 'evidence' ? (
                <Evidence research={research} onClose={closeOverlay} />
              ) : (
                <Concept onClose={closeOverlay} />
              )}
            </motion.div>
          )}
        </AnimatePresence>
        <Rail
          health={health}
          round={screen === 'round' || screen === 'standing' ? state.roundsPlayed : null}
          inert={overlay !== null}
        />
      </div>
    </MotionConfig>
  )
}
