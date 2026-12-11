export const EASE_POWER3_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'
export const EASE_POWER2_IN = 'cubic-bezier(0.55, 0.055, 0.675, 0.19)'
export const EASE_BACK_OUT_16 = 'cubic-bezier(0.34, 1.56, 0.64, 1)'
export const EASE_BACK_OUT_17 = 'cubic-bezier(0.34, 1.62, 0.64, 1)'
export const EASE_BACK_OUT_18 = 'cubic-bezier(0.34, 1.68, 0.64, 1)'

export function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return false
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function easePower2Out(t: number): number {
    const clamped = Math.max(0, Math.min(1, t))
    return 1 - (1 - clamped) * (1 - clamped)
}

interface IAnimateFromOptions {
    delay?: number
    duration: number
    easing: string
}

/**
 * Hardware-accelerated entrance animation using WAAPI with fill:'backwards'.
 * Holds initial frame during delay and clears transform/opacity automatically on finish
 * so CSS :hover/:active transforms are never overridden.
 */
export function animateFrom(
    el: Element | null,
    from: Keyframe,
    { duration, delay = 0, easing }: IAnimateFromOptions
): Animation | null {
    if (!el || typeof (el as HTMLElement).animate !== 'function') return null
    const to: Keyframe = {}
    if ('opacity' in from) to.opacity = 1
    if ('transform' in from) to.transform = 'none'
    return (el as HTMLElement).animate([from, to], {
        duration,
        delay,
        easing,
        fill: 'backwards'
    })
}

export function animateTo(
    el: Element | null,
    to: Keyframe,
    { duration, delay = 0, easing, fill = 'forwards' }: IAnimateFromOptions & { fill?: FillMode }
): Animation | null {
    if (!el || typeof (el as HTMLElement).animate !== 'function') return null
    const from: Keyframe = {}
    if ('opacity' in to) from.opacity = 1
    if ('transform' in to) from.transform = 'none'
    return (el as HTMLElement).animate([from, to], {
        duration,
        delay,
        easing,
        fill
    })
}

/**
 * Runs the synchronized initial page load choreography matching the reference timeline.
 * Returns a cleanup callback that cancels all in-flight animations.
 */
export function runPageEntranceChoreography(container: HTMLElement): () => void {
    if (prefersReducedMotion()) {
        return () => {}
    }

    const anims: Animation[] = []
    const add = (anim: Animation | null) => {
        if (anim) anims.push(anim)
    }

    const q = (name: string) => container.querySelector(`[data-bento-anim="${name}"]`)
    const qAll = (name: string) => Array.from(container.querySelectorAll(`[data-bento-anim="${name}"]`))

    // 1. Topbar (0ms, 500ms, y:-14)
    add(animateFrom(q('topbar'), { opacity: 0, transform: 'translate3d(0, -14px, 0)' }, { duration: 500, delay: 0, easing: EASE_POWER3_OUT }))

    // 2. Hero card (180ms, 600ms, y:22, scale:0.97)
    add(animateFrom(q('hero'), { opacity: 0, transform: 'translate3d(0, 22px, 0) scale(0.97)' }, { duration: 600, delay: 180, easing: EASE_POWER3_OUT }))

    // 3. Avatar spin-pop (330ms, 800ms, scale:0.5 rotate:-14deg, keeps opacity:1)
    add(animateFrom(q('avatar'), { transform: 'scale(0.5) rotate(-14deg)' }, { duration: 800, delay: 330, easing: EASE_BACK_OUT_17 }))

    // 4. Username & status chip (580ms, 650ms, 500ms, x:-14)
    add(animateFrom(q('username'), { opacity: 0, transform: 'translate3d(-14px, 0, 0)' }, { duration: 500, delay: 580, easing: EASE_POWER3_OUT }))
    add(animateFrom(q('chip'), { opacity: 0, transform: 'translate3d(-14px, 0, 0)' }, { duration: 500, delay: 650, easing: EASE_POWER3_OUT }))

    // 5. Traffic block (800ms, 500ms, pure fade only)
    add(animateFrom(q('traffic'), { opacity: 0 }, { duration: 500, delay: 800, easing: EASE_POWER3_OUT }))

    // 6. User & status tiles (950ms + i*70ms, 450ms, y:14)
    qAll('tile').forEach((tile, idx) => {
        add(animateFrom(tile, { opacity: 0, transform: 'translate3d(0, 14px, 0)' }, { duration: 450, delay: 950 + idx * 70, easing: EASE_POWER3_OUT }))
    })

    // 7. Expiry card (1170ms, 500ms, y:16)
    add(animateFrom(q('expiry'), { opacity: 0, transform: 'translate3d(0, 16px, 0)' }, { duration: 500, delay: 1170, easing: EASE_POWER3_OUT }))

    // 8. Install head & platform tabs (1220ms, 1290ms, 450ms, y:14)
    add(animateFrom(q('install-head'), { opacity: 0, transform: 'translate3d(0, 14px, 0)' }, { duration: 450, delay: 1220, easing: EASE_POWER3_OUT }))
    add(animateFrom(q('plat-tabs'), { opacity: 0, transform: 'translate3d(0, 14px, 0)' }, { duration: 450, delay: 1290, easing: EASE_POWER3_OUT }))

    // 9. App cards (1440ms + i*50ms, 400ms, y:12, scale:0.96, back.out(1.6))
    const apps = qAll('app')
    apps.forEach((appEl, idx) => {
        add(animateFrom(appEl, { opacity: 0, transform: 'translate3d(0, 12px, 0) scale(0.96)' }, { duration: 400, delay: 1440 + idx * 50, easing: EASE_BACK_OUT_16 }))
    })

    // 10. Step cards (start = appsEnd - 280ms, stagger 70ms, 500ms, y:20)
    const appsEnd = apps.length > 0 ? 1440 + (apps.length - 1) * 50 + 400 : 1740
    const stepsStart = Math.max(1500, appsEnd - 280)
    const steps = qAll('step')
    steps.forEach((stepEl, idx) => {
        add(animateFrom(stepEl, { opacity: 0, transform: 'translate3d(0, 20px, 0)' }, { duration: 500, delay: stepsStart + idx * 70, easing: EASE_POWER3_OUT }))
    })

    // 11. Mobile FAB (start = stepsEnd - 350ms, 500ms, scale:0.8, back.out(1.8))
    const stepsEnd = steps.length > 0 ? stepsStart + (steps.length - 1) * 70 + 500 : stepsStart + 500
    const fabStart = Math.max(stepsStart, stepsEnd - 350)
    add(animateFrom(q('fab'), { opacity: 0, transform: 'scale(0.8)' }, { duration: 500, delay: fabStart, easing: EASE_BACK_OUT_18 }))

    return () => {
        for (const anim of anims) {
            try {
                anim.cancel()
            } catch {
                // ignore already finished
            }
        }
    }
}
