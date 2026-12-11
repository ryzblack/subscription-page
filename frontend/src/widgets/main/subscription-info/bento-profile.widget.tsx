import { IconAlertCircle, IconCheck, IconClock, IconX } from '@tabler/icons-react'
import clsx from 'clsx'
import { useEffect, useRef } from 'react'

import { useTranslation } from '@shared/hooks'
import { BentoTrafficWave } from '@shared/ui'
import { formatDate, getExpirationTextUtil } from '@shared/utils/config-parser'
import { easePower2Out, prefersReducedMotion } from '@shared/utils/motion/bento-motion'

import { useSubscription } from '@entities/subscription-info-store'

import classes from './bento-profile.module.css'

type StatusTone = 'crit' | 'ok' | 'warn'

function getTrafficPercent(usedBytes: string, limitBytes: string): number {
    const used = Number(usedBytes)
    const limit = Number(limitBytes)
    if (!Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0) {
        return 0
    }
    return Math.min(100, Math.max(0, (used / limit) * 100))
}

function getInitialGlyph(username: string): string {
    const trimmed = username.trim()
    if (!trimmed) return 'U'
    return Array.from(trimmed)[0]?.toUpperCase() ?? 'U'
}

function parseFormattedTraffic(formatted: string): {
    decimals: number
    suffix: string
    value: number
} | null {
    const match = formatted.trim().match(/^(\d+(?:[.,]\d+)?)(.*)$/)
    if (!match) return null
    const rawNum = match[1].replace(',', '.')
    const value = Number(rawNum)
    if (!Number.isFinite(value)) return null
    const dotIdx = rawNum.indexOf('.')
    const decimals = dotIdx >= 0 ? rawNum.length - dotIdx - 1 : 0
    return { value, decimals, suffix: match[2] }
}

export const BentoProfileWidget = () => {
    const { t, currentLang, baseTranslations } = useTranslation()
    const subscription = useSubscription()
    const usedTextRef = useRef<HTMLSpanElement | null>(null)

    const { user } = subscription
    const isActive = user.userStatus === 'ACTIVE'
    const isUnlimited = user.trafficLimit === '0'
    const trafficPercent = getTrafficPercent(user.trafficUsedBytes, user.trafficLimitBytes)

    useEffect(() => {
        const el = usedTextRef.current
        if (!el) return

        const parsed = parseFormattedTraffic(user.trafficUsed)
        if (!parsed || parsed.value <= 0 || prefersReducedMotion()) {
            el.textContent = user.trafficUsed
            return
        }

        el.textContent = `${(0).toFixed(parsed.decimals)}${parsed.suffix}`
        let rafId = 0
        const startTime = performance.now() + 350
        const duration = 1400

        const tick = (now: number) => {
            if (now < startTime) {
                rafId = window.requestAnimationFrame(tick)
                return
            }
            const rawT = Math.min(1, (now - startTime) / duration)
            if (rawT >= 1) {
                el.textContent = user.trafficUsed
                return
            }
            const currentVal = parsed.value * easePower2Out(rawT)
            el.textContent = `${currentVal.toFixed(parsed.decimals)}${parsed.suffix}`
            rafId = window.requestAnimationFrame(tick)
        }

        rafId = window.requestAnimationFrame(tick)
        return () => window.cancelAnimationFrame(rafId)
    }, [user.trafficUsed])

    let tone: StatusTone = 'crit'
    if (isActive && user.daysLeft > 3) {
        tone = 'ok'
    } else if (isActive && user.daysLeft >= 0) {
        tone = 'warn'
    }

    const toneClass =
        tone === 'ok' ? classes.toneOk : tone === 'warn' ? classes.toneWarn : classes.toneCrit

    const statusText = isActive ? t(baseTranslations.active) : t(baseTranslations.inactive)
    const statusIcon =
        tone === 'ok' ? (
            <IconCheck size={14} stroke={2.4} />
        ) : tone === 'warn' ? (
            <IconAlertCircle size={14} stroke={2.2} />
        ) : (
            <IconX size={14} stroke={2.4} />
        )

    const expirationHeadline = getExpirationTextUtil(user.expiresAt, currentLang, baseTranslations)
    const formattedDate = formatDate(user.expiresAt, currentLang, baseTranslations)
    const avatarGlyph = getInitialGlyph(user.username)

    return (
        <section className={classes.side}>
            <div className={classes.hero} data-bento-anim="hero">
                <div aria-hidden="true" className={classes.heroShape} />
                <div className={classes.heroTop}>
                    <div className={classes.avatarWrap} data-bento-anim="avatar">
                        <div aria-hidden="true" className={classes.avatarHalo} />
                        <div className={classes.avatarFace}>{avatarGlyph}</div>
                    </div>
                    <div className={classes.heroIdentity}>
                        <h2
                            className={classes.username}
                            data-bento-anim="username"
                            title={user.username}
                        >
                            {user.username}
                        </h2>
                        <span
                            className={clsx(
                                classes.statusChip,
                                tone === 'warn' && classes.statusChipWarn,
                                tone === 'crit' && classes.statusChipCrit
                            )}
                            data-bento-anim="chip"
                        >
                            {statusIcon}
                            <span>{statusText}</span>
                        </span>
                    </div>
                </div>

                <div className={classes.trafficBlock} data-bento-anim="traffic">
                    <div className={classes.trafficHead}>
                        <span className={classes.trafficLabel}>
                            {t(baseTranslations.bandwidth)}
                        </span>
                        <span className={classes.trafficNumbers}>
                            <span className={classes.trafficUsed} ref={usedTextRef}>
                                {user.trafficUsed}
                            </span>
                            <span className={classes.trafficSlash}>/</span>
                            <span className={classes.trafficCap}>
                                {isUnlimited ? '∞' : user.trafficLimit}
                            </span>
                        </span>
                    </div>
                    <BentoTrafficWave isUnlimited={isUnlimited} percent={trafficPercent} />
                </div>
            </div>

            <div className={classes.tiles}>
                <div className={classes.tile} data-bento-anim="tile">
                    <span className={classes.tileLabel}>{t(baseTranslations.name)}</span>
                    <span className={classes.tileValue} title={user.username}>
                        {user.username}
                    </span>
                </div>

                <div className={clsx(classes.tile, toneClass)} data-bento-anim="tile">
                    <span className={classes.tileLabel}>{t(baseTranslations.status)}</span>
                    <span className={classes.tileValue}>{statusText}</span>
                </div>
            </div>

            <div className={clsx(classes.expiry, toneClass)} data-bento-anim="expiry">
                <div aria-hidden="true" className={classes.expiryShape} />
                <div className={classes.expiryIcon}>
                    <IconClock size={22} stroke={2.1} />
                </div>
                <div className={classes.expiryBody}>
                    <span className={classes.expiryMain} title={expirationHeadline}>
                        {expirationHeadline}
                    </span>
                    <span className={classes.expirySub} title={formattedDate}>
                        {formattedDate}
                    </span>
                </div>
            </div>
        </section>
    )
}
