import clsx from 'clsx'
import { useEffect, useId, useRef } from 'react'

import { easePower2Out, prefersReducedMotion } from '@shared/utils/motion/bento-motion'

import classes from './bento-shapes.module.css'

const WAVE_PATH =
    'M0 10 Q6 1 12 10 T24 10 T36 10 T48 10 T60 10 T72 10 T84 10 T96 10 T108 10 T120 10 T132 10 T144 10 T156 10 T168 10 T180 10 T192 10 T204 10 T216 10 T228 10 T240 10'

interface IFourierShapeSpec {
    a0: number
    terms: [number, number, number][]
}

/**
 * Synthesizes a closed smooth cubic Bezier SVG path in normalized [0..1] objectBoundingBox
 * coordinates from radial Fourier harmonics using Catmull-Rom to cubic Bezier conversion.
 * Fixed segment count guarantees 1:1 point correspondence for native SVG SMIL morphing.
 */
function buildFourierCubicPath(spec: IFourierShapeSpec, segments: number): string {
    const pts: [number, number][] = []
    for (let i = 0; i < segments; i++) {
        const theta = (i / segments) * Math.PI * 2
        let r = spec.a0
        for (const [k, ak, bk] of spec.terms) {
            r += ak * Math.cos(k * theta) + bk * Math.sin(k * theta)
        }
        const x = Math.max(0, Math.min(1, 0.5 + r * Math.cos(theta)))
        const y = Math.max(0, Math.min(1, 0.5 + r * Math.sin(theta)))
        pts.push([x, y])
    }

    const fmt = (n: number) => Number(n.toFixed(4))
    let d = `M${fmt(pts[0][0])} ${fmt(pts[0][1])}`
    for (let i = 0; i < segments; i++) {
        const p0 = pts[(i - 1 + segments) % segments]
        const p1 = pts[i]
        const p2 = pts[(i + 1) % segments]
        const p3 = pts[(i + 2) % segments]

        const c1x = p1[0] + (p2[0] - p0[0]) / 6
        const c1y = p1[1] + (p2[1] - p0[1]) / 6
        const c2x = p2[0] - (p3[0] - p1[0]) / 6
        const c2y = p2[1] - (p3[1] - p1[1]) / 6
        d += `C${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(p2[0])} ${fmt(p2[1])}`
    }

    return `${d}Z`
}

// #bentoMorph (17s SMIL, 64 cubic segments): 9-lobe organic cookie <-> 4-lobe rounded clover
const MORPH_SPECS: IFourierShapeSpec[] = [
    { a0: 0.4739, terms: [[1, 0, 0.0085], [9, 0, -0.0202]] },
    {
        a0: 0.5286,
        terms: [
            [4, -0.063, -0.0001],
            [8, -0.0149, -0.0001],
            [12, -0.0069, -0.0001],
            [16, -0.0039, -0.0001]
        ]
    }
]

// #bentoFlow (26s SMIL, 56 cubic segments): 9-lobe cookie -> 16-lobe burst -> 8-lobe flower -> 4-lobe clover -> 6-lobe gem
const FLOW_SPECS: IFourierShapeSpec[] = [
    { a0: 0.4738, terms: [[1, 0, 0.0087], [9, 0, -0.0201]] },
    { a0: 0.3718, terms: [[8, 0.0048, 0], [16, 0.0531, 0.0005]] },
    {
        a0: 0.4102,
        terms: [
            [4, 0.0593, 0],
            [8, 0.0294, 0],
            [12, -0.0122, 0],
            [16, -0.0063, 0],
            [20, 0.0057, 0]
        ]
    },
    {
        a0: 0.5283,
        terms: [
            [4, -0.0637, 0],
            [8, -0.0151, -0.0001],
            [12, -0.0064, -0.0001],
            [16, -0.0039, -0.0001]
        ]
    },
    { a0: 0.4584, terms: [[6, -0.0224, -0.0002], [12, -0.0035, -0.0001]] }
]

// #bentoFlow2 (19s SMIL, 48 cubic segments): 6-lobe -> 4-lobe puffy -> 5-lobe -> 4-lobe clover/diamond
const FLOW2_SPECS: IFourierShapeSpec[] = [
    {
        a0: 0.4573,
        terms: [
            [2, 0.0387, -0.0001],
            [4, -0.02, 0.0001],
            [6, 0.0133, 0.0003],
            [8, 0.0089, 0.0003]
        ]
    },
    { a0: 0.4614, terms: [[4, -0.0705, 0], [8, -0.0071, 0]] },
    {
        a0: 0.4841,
        terms: [
            [1, -0.0001, 0.0344],
            [2, -0.0083, 0],
            [4, 0.0063, 0.0003],
            [5, 0.0003, -0.0325],
            [6, 0.0058, -0.0001],
            [10, -0.0036, -0.0002]
        ]
    },
    {
        a0: 0.5145,
        terms: [
            [2, 0.0033, -0.0187],
            [4, -0.0553, -0.0124],
            [8, 0.0088, 0.0044]
        ]
    }
]

const MORPH_PATHS = MORPH_SPECS.map((spec) => buildFourierCubicPath(spec, 64))
const MORPH_VALUES = [...MORPH_PATHS, MORPH_PATHS[0]].join(';')

const FLOW_PATHS = FLOW_SPECS.map((spec) => buildFourierCubicPath(spec, 56))
const FLOW_VALUES = [...FLOW_PATHS, FLOW_PATHS[0]].join(';')

const FLOW2_PATHS = FLOW2_SPECS.map((spec) => buildFourierCubicPath(spec, 48))
const FLOW2_VALUES = [...FLOW2_PATHS, FLOW2_PATHS[0]].join(';')

const PATH_FLOWER = buildFourierCubicPath(
    { a0: 0.4266, terms: [[8, 0.0748, 0.0001], [16, -0.0055, 0.0002]] },
    48
)
const PATH_PUFFY = buildFourierCubicPath(
    {
        a0: 0.4088,
        terms: [
            [4, 0.0571, -0.0004],
            [8, 0.0317, -0.0001],
            [12, -0.0089, 0.0003],
            [16, -0.007, 0.0002],
            [20, 0.0045, -0.0002]
        ]
    },
    48
)
const PATH_GEM = buildFourierCubicPath(
    {
        a0: 0.4637,
        terms: [
            [2, 0.0279, 0.0003],
            [4, -0.0109, -0.0005],
            [6, 0.0067, 0.0008],
            [8, 0.0126, -0.001]
        ]
    },
    48
)
const PATH_CLOVER = buildFourierCubicPath(
    { a0: 0.5286, terms: [[4, -0.063, 0], [8, -0.0149, 0], [12, -0.0069, 0]] },
    48
)
const PATH_SUNNY = buildFourierCubicPath({ a0: 0.3573, terms: [[16, 0.0855, 0.0002]] }, 56)

export function BentoShapeDefs() {
    const svgRef = useRef<SVGSVGElement | null>(null)

    useEffect(() => {
        if (typeof window === 'undefined' || !svgRef.current) return
        const svg = svgRef.current
        const mql = window.matchMedia('(prefers-reduced-motion: reduce)')

        const syncReducedMotion = () => {
            if (mql.matches) {
                if (typeof svg.pauseAnimations === 'function') {
                    svg.pauseAnimations()
                }
                if (typeof svg.setCurrentTime === 'function') {
                    svg.setCurrentTime(0)
                }
            } else if (typeof svg.unpauseAnimations === 'function') {
                svg.unpauseAnimations()
            }
        }

        syncReducedMotion()
        mql.addEventListener('change', syncReducedMotion)
        return () => mql.removeEventListener('change', syncReducedMotion)
    }, [])

    return (
        <svg
            aria-hidden="true"
            className={classes.defsSvg}
            focusable="false"
            height="0"
            id="bento-defs"
            ref={svgRef}
            width="0"
        >
            <defs>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoMorph">
                    <path d={MORPH_PATHS[0]}>
                        <animate
                            attributeName="d"
                            calcMode="spline"
                            dur="17s"
                            keySplines="0.4 0 0.2 1;0.4 0 0.2 1"
                            keyTimes="0;0.5;1"
                            repeatCount="indefinite"
                            values={MORPH_VALUES}
                        />
                    </path>
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoFlow">
                    <path d={FLOW_PATHS[0]}>
                        <animate
                            attributeName="d"
                            calcMode="spline"
                            dur="26s"
                            keySplines="0.2 0 0 1;0.2 0 0 1;0.2 0 0 1;0.2 0 0 1;0.2 0 0 1"
                            keyTimes="0;0.2;0.4;0.6;0.8;1"
                            repeatCount="indefinite"
                            values={FLOW_VALUES}
                        />
                    </path>
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoFlow2">
                    <path d={FLOW2_PATHS[0]}>
                        <animate
                            attributeName="d"
                            calcMode="spline"
                            dur="19s"
                            keySplines="0.2 0 0 1;0.2 0 0 1;0.2 0 0 1;0.2 0 0 1"
                            keyTimes="0;0.25;0.5;0.75;1"
                            repeatCount="indefinite"
                            values={FLOW2_VALUES}
                        />
                    </path>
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

const CAPPED_REVEAL_DELAY_MS = 350
const CAPPED_REVEAL_DURATION_MS = 1400

export function BentoTrafficWave({ isUnlimited, percent }: IBentoTrafficWaveProps) {
    const clipId = useId()
    const clipRectRef = useRef<SVGRectElement | null>(null)
    const clamped = Math.max(0, Math.min(100, percent))
    const targetWidth = (clamped / 100) * 240

    useEffect(() => {
        const rect = clipRectRef.current
        if (!rect || isUnlimited) return

        if (prefersReducedMotion()) {
            rect.setAttribute('width', targetWidth.toFixed(2))
            return
        }

        rect.setAttribute('width', '0')
        let rafId = 0
        const startTime = performance.now() + CAPPED_REVEAL_DELAY_MS

        const tick = (now: number) => {
            if (now < startTime) {
                rafId = window.requestAnimationFrame(tick)
                return
            }
            const rawT = Math.min(1, (now - startTime) / CAPPED_REVEAL_DURATION_MS)
            const currentWidth = targetWidth * easePower2Out(rawT)
            rect.setAttribute('width', currentWidth.toFixed(2))
            if (rawT < 1) {
                rafId = window.requestAnimationFrame(tick)
            }
        }

        rafId = window.requestAnimationFrame(tick)
        return () => window.cancelAnimationFrame(rafId)
    }, [isUnlimited, targetWidth])

    return (
        <svg
            aria-hidden="true"
            className={classes.wave}
            focusable="false"
            preserveAspectRatio="none"
            viewBox="0 0 240 20"
        >
            <defs>
                <clipPath id={clipId}>
                    <rect height="20" ref={clipRectRef} width="0" x="0" y="0" />
                </clipPath>
            </defs>
            <path className={classes.waveTrack} d={WAVE_PATH} />
            <path
                className={clsx(classes.waveFlow, !isUnlimited && classes.waveFlowCapped)}
                d={WAVE_PATH}
            />
            {!isUnlimited && (
                <path
                    className={clsx(
                        classes.waveFill,
                        clamped >= 90 && classes.waveFillCrit,
                        clamped >= 75 && clamped < 90 && classes.waveFillWarn
                    )}
                    clipPath={`url(#${clipId})`}
                    d={WAVE_PATH}
                />
            )}
        </svg>
    )
}
