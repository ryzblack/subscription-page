import { Collapse } from '@mantine/core'
import { IconAlertCircle, IconCheck, IconChevronDown, IconClock, IconX } from '@tabler/icons-react'
import clsx from 'clsx'
import { useState } from 'react'

import { useTranslation } from '@shared/hooks'
import { BentoTrafficWave } from '@shared/ui'
import { formatDate, getExpirationTextUtil } from '@shared/utils/config-parser'
import { vibrate } from '@shared/utils/vibrate'

import { useSubscription } from '@entities/subscription-info-store'

import classes from './bento-profile.module.css'

type StatusTone = 'crit' | 'ok' | 'warn'

interface IBentoProfileProps {
    collapsible?: boolean
}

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

export const BentoProfileWidget = ({ collapsible = false }: IBentoProfileProps) => {
    const { t, currentLang, baseTranslations } = useTranslation()
    const subscription = useSubscription()
    const [isExpanded, setIsExpanded] = useState(!collapsible)

    const { user } = subscription
    const isActive = user.userStatus === 'ACTIVE'
    const isUnlimited = user.trafficLimit === '0'
    const trafficPercent = getTrafficPercent(user.trafficUsedBytes, user.trafficLimitBytes)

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

    const detailsSection = (
        <>
            <div className={classes.tiles}>
                <div className={classes.tile}>
                    <span className={classes.tileLabel}>{t(baseTranslations.name)}</span>
                    <span className={classes.tileValue} title={user.username}>
                        {user.username}
                    </span>
                </div>

                <div className={clsx(classes.tile, toneClass)}>
                    <span className={classes.tileLabel}>{t(baseTranslations.status)}</span>
                    <span className={classes.tileValue}>{statusText}</span>
                </div>
            </div>

            <div className={clsx(classes.expiry, toneClass)}>
                <div aria-hidden="true" className={classes.expiryShape} />
                <div className={classes.expiryIcon}>
                    <IconClock size={20} stroke={2.2} />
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
        </>
    )

    if (collapsible) {
        return (
            <section className={classes.side}>
                <div
                    className={clsx(
                        classes.hero,
                        classes.heroCollapsed,
                        !isExpanded && classes.heroCollapsedOnly
                    )}
                >
                    <div aria-hidden="true" className={classes.heroShape} />
                    <button
                        aria-expanded={isExpanded}
                        className={classes.collapseToggle}
                        onClick={() => {
                            vibrate('tap')
                            setIsExpanded((prev) => !prev)
                        }}
                        type="button"
                    >
                        <div className={classes.heroTop}>
                            <div className={classes.avatarWrap}>
                                <div aria-hidden="true" className={classes.avatarHalo} />
                                <div className={classes.avatarFace}>{avatarGlyph}</div>
                            </div>
                            <div className={classes.heroIdentity}>
                                <h2 className={classes.username} title={user.username}>
                                    {user.username}
                                </h2>
                                <span
                                    className={clsx(
                                        classes.statusChip,
                                        tone === 'warn' && classes.statusChipWarn,
                                        tone === 'crit' && classes.statusChipCrit
                                    )}
                                >
                                    {statusIcon}
                                    <span>{statusText}</span>
                                </span>
                            </div>
                        </div>

                        <span className={clsx(classes.chevron, isExpanded && classes.chevronOpen)}>
                            <IconChevronDown size={18} />
                        </span>
                    </button>

                    <div className={classes.trafficBlock}>
                        <div className={classes.trafficHead}>
                            <span className={classes.trafficLabel}>
                                {t(baseTranslations.bandwidth)}
                            </span>
                            <span className={classes.trafficNumbers}>
                                <span className={classes.trafficUsed}>{user.trafficUsed}</span>
                                <span className={classes.trafficSlash}>/</span>
                                <span className={classes.trafficCap}>
                                    {isUnlimited ? '∞' : user.trafficLimit}
                                </span>
                            </span>
                        </div>
                        <BentoTrafficWave isUnlimited={isUnlimited} percent={trafficPercent} />
                    </div>
                </div>

                <Collapse expanded={isExpanded} keepMounted>
                    <div className={classes.collapseDetails}>{detailsSection}</div>
                </Collapse>
            </section>
        )
    }

    return (
        <section className={classes.side}>
            <div className={classes.hero}>
                <div aria-hidden="true" className={classes.heroShape} />
                <div className={classes.heroTop}>
                    <div className={classes.avatarWrap}>
                        <div aria-hidden="true" className={classes.avatarHalo} />
                        <div className={classes.avatarFace}>{avatarGlyph}</div>
                    </div>
                    <div className={classes.heroIdentity}>
                        <h2 className={classes.username} title={user.username}>
                            {user.username}
                        </h2>
                        <span
                            className={clsx(
                                classes.statusChip,
                                tone === 'warn' && classes.statusChipWarn,
                                tone === 'crit' && classes.statusChipCrit
                            )}
                        >
                            {statusIcon}
                            <span>{statusText}</span>
                        </span>
                    </div>
                </div>

                <div className={classes.trafficBlock}>
                    <div className={classes.trafficHead}>
                        <span className={classes.trafficLabel}>
                            {t(baseTranslations.bandwidth)}
                        </span>
                        <span className={classes.trafficNumbers}>
                            <span className={classes.trafficUsed}>{user.trafficUsed}</span>
                            <span className={classes.trafficSlash}>/</span>
                            <span className={classes.trafficCap}>
                                {isUnlimited ? '∞' : user.trafficLimit}
                            </span>
                        </span>
                    </div>
                    <BentoTrafficWave isUnlimited={isUnlimited} percent={trafficPercent} />
                </div>
            </div>

            {detailsSection}
        </section>
    )
}
