import { useEffect, useRef, useState } from 'react'
import { reducedMotion } from '../lib/exit'
import { color, radius, size } from '../theme'
import Icon from './Icon'

/**
 * The parts of a long form in one row: where you are, what is filled in, and
 * what needs fixing. A tap goes there. Parts are found by their `data-step`.
 */
export default function FormSteps({ steps, formRef }) {
  const bar = useRef(null)
  const [current, setCurrent] = useState(steps[0].key)

  useEffect(() => {
    const scroller = bar.current.closest('.layer')
    if (!scroller) return
    let frame = 0
    const read = () => {
      frame = 0
      if (!formRef.current) return // the form closed while still scrolling
      const parts = [...formRef.current.querySelectorAll('[data-step]')]
      const line = bar.current.getBoundingClientRect().bottom + 80
      const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4
      const passed = parts.filter((p) => p.getBoundingClientRect().top <= line)
      const on = atEnd ? parts[parts.length - 1] : (passed[passed.length - 1] ?? parts[0])
      if (on) setCurrent(on.dataset.step)
    }
    const onScroll = () => (frame ||= requestAnimationFrame(read))
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [formRef])

  const go = (key) =>
    formRef.current
      .querySelector(`[data-step="${key}"]`)
      ?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })

  return (
    <div ref={bar} className="form-steps" style={styles.bar} role="group" aria-label="Parts of the form">
      {steps.map((s) => {
        const active = s.key === current
        return (
          <button
            key={s.key}
            type="button"
            aria-label={`${s.label}${s.wrong ? ', needs fixing' : s.done ? ', filled in' : ''}`}
            aria-current={active ? 'step' : undefined}
            onClick={() => go(s.key)}
            style={{ ...styles.step, color: active ? color.text : color.muted }}
          >
            <span
              style={{
                ...styles.dot,
                color: s.hue,
                background: `color-mix(in srgb, ${s.hue} ${active ? 30 : 13}%, transparent)`,
                ...(active ? { boxShadow: `inset 0 0 0 1.5px ${s.hue}` } : {}),
              }}
            >
              <Icon name={s.icon} size={19} strokeWidth={2.1} />
              {(s.wrong || s.done) && (
                <span className="pop" style={{ ...styles.mark, background: s.wrong ? color.danger : color.success }}>
                  {s.wrong ? '!' : <Icon name="check" size={10} strokeWidth={4} />}
                </span>
              )}
            </span>
            <span style={styles.label}>{s.label}</span>
          </button>
        )
      })}
    </div>
  )
}

const styles = {
  bar: { display: 'flex', padding: '4px 8px 8px', background: color.bg, flexShrink: 0 },
  step: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    border: 'none',
    background: 'none',
  },
  dot: { position: 'relative', width: 36, height: 36, borderRadius: radius.pill, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  mark: {
    position: 'absolute',
    right: -4,
    bottom: -3,
    width: 17,
    height: 17,
    borderRadius: radius.pill,
    border: '2px solid var(--bg)',
    boxSizing: 'content-box',
    margin: -2,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: color.onPrimary,
    fontSize: size.caption,
    fontWeight: 700,
  },
  label: { maxWidth: '100%', overflow: 'hidden', whiteSpace: 'nowrap', fontSize: size.caption, lineHeight: '16px', fontWeight: 600 },
}
