import clsx from 'clsx'
import { useEffect, useId, useRef, useState } from 'react'

import classes from './bento-shapes.module.css'

const WAVE_PATH =
    'M0 10 Q6 1 12 10 T24 10 T36 10 T48 10 T60 10 T72 10 T84 10 T96 10 T108 10 T120 10 T132 10 T144 10 T156 10 T168 10 T180 10 T192 10 T204 10 T216 10 T228 10 T240 10'

const MORPH_SAMPLES = 96

/**
 * Samples polar coordinates for a normalized (0..1) scalloped shape with fixed point count
 * so any two shapes can be smoothly interpolated 1:1 in real time.
 */
function sampleScallopPoints(
    lobes: number,
    innerR: number,
    outerR: number,
    phase = 0,
    samples = MORPH_SAMPLES
): [number, number][] {
    const pts: [number, number][] = []
    for (let i = 0; i < samples; i++) {
        const angle = (i / samples) * Math.PI * 2
        const wave = 0.5 + 0.5 * Math.cos(lobes * (angle - phase))
        const r = innerR + (outerR - innerR) * wave
        pts.push([0.5 + r * Math.cos(angle), 0.5 + r * Math.sin(angle)])
    }
    return pts
}

function pointsToSvgPath(pts: [number, number][]): string {
    if (pts.length === 0) return ''
    let d = `M ${pts[0][0].toFixed(4)} ${pts[0][1].toFixed(4)}`
    for (let i = 1; i < pts.length; i++) {
        d += ` L ${pts[i][0].toFixed(4)} ${pts[i][1].toFixed(4)}`
    }
    return `${d} Z`
}

function interpolatePoints(
    from: [number, number][],
    to: [number, number][],
    t: number
): [number, number][] {
    const out: [number, number][] = []
    for (let i = 0; i < from.length; i++) {
        out.push([
            from[i][0] + (to[i][0] - from[i][0]) * t,
            from[i][1] + (to[i][1] - from[i][1]) * t
        ])
    }
    return out
}

function easeInOutSine(t: number): number {
    return -(Math.cos(Math.PI * t) - 1) / 2
}

/**
 * Generates a normalized (0..1) rounded polygon path (e.g., hexagon gem).
 */
function buildRoundedPolygon(sides: number, radius: number, roundness: number, phase = 0): string {
    const verts: [number, number][] = []
    for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 + phase
        verts.push([0.5 + radius * Math.cos(a), 0.5 + radius * Math.sin(a)])
    }

    const parts: string[] = []
    for (let i = 0; i < sides; i++) {
        const prev = verts[(i - 1 + sides) % sides]
        const curr = verts[i]
        const next = verts[(i + 1) % sides]

        const p1x = curr[0] + (prev[0] - curr[0]) * roundness
        const p1y = curr[1] + (prev[1] - curr[1]) * roundness
        const p2x = curr[0] + (next[0] - curr[0]) * roundness
        const p2y = curr[1] + (next[1] - curr[1]) * roundness

        if (i === 0) {
            parts.push(`M ${p1x.toFixed(4)} ${p1y.toFixed(4)}`)
        } else {
            parts.push(`L ${p1x.toFixed(4)} ${p1y.toFixed(4)}`)
        }
        parts.push(
            `Q ${curr[0].toFixed(4)} ${curr[1].toFixed(4)} ${p2x.toFixed(4)} ${p2y.toFixed(4)}`
        )
    }

    return `${parts.join(' ')} Z`
}

// Primary morph targets matching reference (#shMorph):
// Cycles smoothly between 12-lobe cookie, 4-lobe clover, 8-lobe flower, and 6-lobe cookie.
const MORPH_KEYFRAMES: [number, number][][] = [
    sampleScallopPoints(12, 0.435, 0.498, 0),
    sampleScallopPoints(4, 0.375, 0.498, Math.PI / 4),
    sampleScallopPoints(8, 0.405, 0.498, 0),
    sampleScallopPoints(6, 0.415, 0.498, Math.PI / 6)
]

// Decorative corner blob morph targets (#bentoFlow & #bentoFlow2) — continuous organic breathing
const FLOW_KEYFRAMES: [number, number][][] = [
    sampleScallopPoints(14, 0.375, 0.498, 0),
    sampleScallopPoints(8, 0.405, 0.498, 0.35),
    sampleScallopPoints(11, 0.39, 0.498, 0.15),
    sampleScallopPoints(6, 0.415, 0.498, 0.5)
]

const FLOW2_KEYFRAMES: [number, number][][] = [
    sampleScallopPoints(5, 0.4, 0.498, 0.3),
    sampleScallopPoints(8, 0.415, 0.498, 0.1),
    sampleScallopPoints(4, 0.385, 0.498, Math.PI / 4),
    sampleScallopPoints(7, 0.405, 0.498, 0.6)
]

// Static wavy cookie clipPath specifically for brand logo (exact photo silhouette)
const PATH_LOGO_COOKIE = pointsToSvgPath(sampleScallopPoints(10, 0.425, 0.498, 0))
const PATH_MORPH_INIT = pointsToSvgPath(MORPH_KEYFRAMES[0])
const PATH_FLOW_INIT = pointsToSvgPath(FLOW_KEYFRAMES[0])
const PATH_FLOW2_INIT = pointsToSvgPath(FLOW2_KEYFRAMES[0])
const PATH_CLOVER = pointsToSvgPath(sampleScallopPoints(4, 0.39, 0.495, Math.PI / 4))
const PATH_FLOWER = pointsToSvgPath(sampleScallopPoints(8, 0.35, 0.495, 0))
const PATH_PUFFY = pointsToSvgPath(sampleScallopPoints(4, 0.34, 0.495, 0))
const PATH_SUNNY = pointsToSvgPath(sampleScallopPoints(12, 0.37, 0.495, 0))
const PATH_GEM = buildRoundedPolygon(6, 0.49, 0.24, 0)

function evaluateMorphCycle(
    frames: [number, number][][],
    elapsedMs: number,
    holdMs: number,
    transitionMs: number
): string {
    const stepMs = holdMs + transitionMs
    const totalMs = stepMs * frames.length
    const pos = ((elapsedMs % totalMs) + totalMs) % totalMs
    const idx = Math.floor(pos / stepMs)
    const localMs = pos - idx * stepMs

    if (localMs <= holdMs) {
        return pointsToSvgPath(frames[idx])
    }

    const nextIdx = (idx + 1) % frames.length
    const rawT = Math.min(1, (localMs - holdMs) / transitionMs)
    const easedT = easeInOutSine(rawT)
    return pointsToSvgPath(interpolatePoints(frames[idx], frames[nextIdx], easedT))
}

export function BentoShapeDefs() {
    const morphPathRef = useRef<SVGPathElement | null>(null)
    const flowPathRef = useRef<SVGPathElement | null>(null)
    const flow2PathRef = useRef<SVGPathElement | null>(null)

    useEffect(() => {
        if (typeof window === 'undefined') return
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
        if (reducedMotion.matches) return

        let rafId = 0
        let start: number | null = null

        const tick = (now: number) => {
            if (start === null) {
                start = now
            }
            const elapsed = Math.max(0, now - start)

            if (morphPathRef.current) {
                morphPathRef.current.setAttribute(
                    'd',
                    evaluateMorphCycle(MORPH_KEYFRAMES, elapsed, 1800, 1500)
                )
            }

            if (flowPathRef.current) {
                flowPathRef.current.setAttribute(
                    'd',
                    evaluateMorphCycle(FLOW_KEYFRAMES, elapsed + 400, 350, 3400)
                )
            }

            if (flow2PathRef.current) {
                flow2PathRef.current.setAttribute(
                    'd',
                    evaluateMorphCycle(FLOW2_KEYFRAMES, elapsed + 1600, 350, 3800)
                )
            }

            rafId = window.requestAnimationFrame(tick)
        }

        rafId = window.requestAnimationFrame(tick)
        return () => window.cancelAnimationFrame(rafId)
    }, [])

    return (
        <svg aria-hidden="true" className={classes.defsSvg} focusable="false">
            <defs>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoLogoCookie">
                    <path d={PATH_LOGO_COOKIE} />
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoMorph">
                    <path d={PATH_MORPH_INIT} ref={morphPathRef} />
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoFlow">
                    <path d={PATH_FLOW_INIT} ref={flowPathRef} />
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoFlow2">
                    <path d={PATH_FLOW2_INIT} ref={flow2PathRef} />
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoClover">
                    <path d={PATH_CLOVER} />
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoFlower">
                    <path d={PATH_FLOWER} />
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoPuffy">
                    <path d={PATH_PUFFY} />
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoSunny">
                    <path d={PATH_SUNNY} />
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoGem">
                    <path d={PATH_GEM} />
                </clipPath>
            </defs>
        </svg>
    )
}

export function BentoAmbientBackground() {
    return (
        <div aria-hidden="true" className={classes.ambient}>
            <i className={clsx(classes.blob, classes.blobA)} />
            <i className={clsx(classes.blob, classes.blobB)} />
            <i className={clsx(classes.blob, classes.blobC)} />
            <i className={clsx(classes.blob, classes.blobD)} />
            <i className={clsx(classes.blob, classes.blobE)} />
        </div>
    )
}

interface IBentoTrafficWaveProps {
    isUnlimited: boolean
    percent: number
}

export function BentoTrafficWave({ isUnlimited, percent }: IBentoTrafficWaveProps) {
    const clipId = useId()
    const [revealed, setRevealed] = useState(false)

    useEffect(() => {
        const raf = window.requestAnimationFrame(() => {
            setRevealed(true)
        })
        return () => window.cancelAnimationFrame(raf)
    }, [])

    const clamped = Math.max(0, Math.min(100, percent))
    const targetPercent = revealed ? clamped : 0
    const fillWidth = Math.max(targetPercent > 0 ? 10 : 0, (targetPercent / 100) * 240)
    const rightInset = `${(100 - (fillWidth / 240) * 100).toFixed(2)}%`

    return (
        <svg
            aria-hidden="true"
            className={classes.wave}
            focusable="false"
            preserveAspectRatio="none"
            viewBox="0 0 240 20"
        >
            <path className={classes.waveTrack} d={WAVE_PATH} />
            {isUnlimited ? (
                <path className={classes.waveFlow} d={WAVE_PATH} />
            ) : (
                <>
                    <defs>
                        <clipPath id={clipId}>
                            <rect
                                className={classes.waveClipRect}
                                height="20"
                                width={fillWidth}
                                x="0"
                                y="0"
                            />
                        </clipPath>
                    </defs>
                    <path
                        className={clsx(
                            classes.waveFill,
                            clamped >= 90 && classes.waveFillCrit,
                            clamped >= 75 && clamped < 90 && classes.waveFillWarn
                        )}
                        d={WAVE_PATH}
                        style={{ clipPath: `inset(0 ${rightInset} 0 0)` }}
                    />
                    <path
                        className={classes.waveFlowCapped}
                        clipPath={`url(#${clipId})`}
                        d={WAVE_PATH}
                    />
                </>
            )}
        </svg>
    )
}
