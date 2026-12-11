import clsx from 'clsx'

import classes from './bento-shapes.module.css'

const WAVE_PATH =
    'M0 10 Q6 1 12 10 T24 10 T36 10 T48 10 T60 10 T72 10 T84 10 T96 10 T108 10 T120 10 T132 10 T144 10 T156 10 T168 10 T180 10 T192 10 T204 10 T216 10 T228 10 T240 10'

/**
 * Generates a normalized (0..1) scalloped organic SVG path for objectBoundingBox clipPaths.
 */
function buildScallopPath(lobes: number, innerR: number, outerR: number, phase = 0): string {
    const steps = lobes * 12
    const pts: [number, number][] = []

    for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2 + phase
        const wave = 0.5 + 0.5 * Math.cos(lobes * (angle - phase))
        const r = innerR + (outerR - innerR) * wave
        const x = 0.5 + r * Math.cos(angle)
        const y = 0.5 + r * Math.sin(angle)
        pts.push([Number(x.toFixed(4)), Number(y.toFixed(4))])
    }

    if (pts.length === 0) return ''
    return `M ${pts[0][0]} ${pts[0][1]} ${pts
        .slice(1)
        .map(([x, y]) => `L ${x} ${y}`)
        .join(' ')} Z`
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

const PATH_MORPH = buildScallopPath(4, 0.365, 0.495, Math.PI / 4)
const PATH_FLOW = buildScallopPath(10, 0.42, 0.495, 0)
const PATH_FLOW2 = buildScallopPath(5, 0.41, 0.495, 0.3)
const PATH_CLOVER = buildScallopPath(4, 0.39, 0.495, Math.PI / 4)
const PATH_FLOWER = buildScallopPath(8, 0.35, 0.495, 0)
const PATH_PUFFY = buildScallopPath(4, 0.34, 0.495, 0)
const PATH_SUNNY = buildScallopPath(12, 0.37, 0.495, 0)
const PATH_GEM = buildRoundedPolygon(6, 0.49, 0.24, 0)

export function BentoShapeDefs() {
    return (
        <svg aria-hidden="true" className={classes.defsSvg} focusable="false">
            <defs>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoMorph">
                    <path d={PATH_MORPH} />
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoFlow">
                    <path d={PATH_FLOW} />
                </clipPath>
                <clipPath clipPathUnits="objectBoundingBox" id="bentoFlow2">
                    <path d={PATH_FLOW2} />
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
    const clamped = Math.max(0, Math.min(100, percent))
    const fillWidth = Math.max(clamped > 0 ? 10 : 0, (clamped / 100) * 240)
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
                <path
                    className={clsx(
                        classes.waveFill,
                        clamped >= 90 && classes.waveFillCrit,
                        clamped >= 75 && clamped < 90 && classes.waveFillWarn
                    )}
                    d={WAVE_PATH}
                    style={{ clipPath: `inset(0 ${rightInset} 0 0)` }}
                />
            )}
        </svg>
    )
}
