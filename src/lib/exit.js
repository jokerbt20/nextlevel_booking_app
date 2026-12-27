import { useLayoutEffect } from 'react'

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const DRAWER = 'cubic-bezier(0.32, 0.72, 0, 1)'

/** How each kind of layer leaves: the way it came. */
const LEAVE = {
  push: (el) => el.animate({ transform: 'translateX(100%)' }, { duration: 340, easing: DRAWER, fill: 'forwards' }),
  modal: (el) => el.animate({ transform: 'translateY(100%)' }, { duration: 340, easing: DRAWER, fill: 'forwards' }),
  island: (el) => el.animate({ transform: 'translateY(-120%) scale(0.7)', opacity: 0 }, { duration: 240, easing: DRAWER, fill: 'forwards' }),
  sheet: (el) => {
    el.animate({ backgroundColor: 'transparent' }, { duration: 300, easing: 'ease', fill: 'forwards' })
    return el.firstElementChild.animate({ transform: 'translateY(100%)' }, { duration: 300, easing: DRAWER, fill: 'forwards' })
  },
}

/**
 * Lets a layer slide away after React has removed it. The real one goes at once,
 * so nothing waits for the animation and back works immediately; a lifeless copy
 * plays the exit in its place.
 */
export function useExit(ref, kind) {
  useLayoutEffect(() => {
    const node = ref.current
    return () => {
      if (!node?.isConnected || reducedMotion()) return
      const parent = node.parentNode
      const ghost = node.cloneNode(true)
      const scrolled = [node, ...node.querySelectorAll('*')].map((el) => el.scrollTop)
      ghost.classList.remove('layer', 'layer-push', 'layer-modal', 'scrim')
      ghost.classList.add('ghost')
      for (const el of [ghost, ...ghost.querySelectorAll('[role="dialog"], [role="alert"], [id]')]) {
        el.removeAttribute('role')
        el.removeAttribute('id')
      }
      ghost.setAttribute('aria-hidden', 'true')
      ghost.inert = true
      queueMicrotask(() => {
        if (node.isConnected || !parent.isConnected) return // still there: a development re-run
        parent.append(ghost)
        ;[ghost, ...ghost.querySelectorAll('*')].forEach((el, i) => scrolled[i] && (el.scrollTop = scrolled[i]))
        const done = () => ghost.remove()
        LEAVE[kind](ghost).finished.then(done, done)
      })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}
