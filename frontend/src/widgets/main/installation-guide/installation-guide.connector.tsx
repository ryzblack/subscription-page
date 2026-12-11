import { ButtonVariant } from '@mantine/core'
import { useClipboard } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import {
    TSubscriptionPageAppConfig,
    TSubscriptionPageButtonConfig,
    TSubscriptionPagePlatformKey
} from '@remnawave/subscription-page-types'
import { IconCheck, IconPlus } from '@tabler/icons-react'
import clsx from 'clsx'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { useTranslation } from '@shared/hooks'
import { getIconFromLibrary } from '@shared/utils/config-parser'
import { constructSubscriptionUrl } from '@shared/utils/construct-subscription-url'
import {
    animateFrom,
    animateTo,
    EASE_BACK_OUT_16,
    EASE_POWER2_IN,
    EASE_POWER3_OUT,
    prefersReducedMotion
} from '@shared/utils/motion/bento-motion'
import { TemplateEngine } from '@shared/utils/template-engine'
import { vibrate } from '@shared/utils/vibrate'

import { useAppConfig } from '@entities/app-config-store'
import { useSubscription } from '@entities/subscription-info-store'

import { IBlockRendererProps } from './components/blocks/renderer-block.interface'
import classes from './installation-guide.module.css'

export type TBlockVariant = 'accordion' | 'cards' | 'minimal' | 'timeline'

interface IProps {
    BlockRenderer: React.ComponentType<IBlockRendererProps>
    hasPlatformApps: Record<TSubscriptionPagePlatformKey, boolean>
    isMobile: boolean
    platform: TSubscriptionPagePlatformKey | undefined
}

const BADGE_TONES = [
    classes.appBadgeTone0,
    classes.appBadgeTone1,
    classes.appBadgeTone2,
    classes.appBadgeTone3
]

export const InstallationGuideConnector = (props: IProps) => {
    const { isMobile, hasPlatformApps, BlockRenderer, platform } = props

    const { t, currentLang, baseTranslations } = useTranslation()

    const { platforms, svgLibrary } = useAppConfig()
    const { copy } = useClipboard({ timeout: 2_000 })
    const subscription = useSubscription()

    const initialPlatform = (() => {
        if (platform && hasPlatformApps[platform]) {
            return platform
        }

        const firstAvailable = (
            Object.keys(hasPlatformApps) as TSubscriptionPagePlatformKey[]
        ).find((key) => hasPlatformApps[key])
        return firstAvailable!
    })()

    const [selectedPlatform, setSelectedPlatform] =
        useState<TSubscriptionPagePlatformKey>(initialPlatform)
    const [selectedAppIndex, setSelectedAppIndex] = useState(0)

    // Displayed state trails selected state by the 200ms exit phase on interactive switches
    const [displayedPlatform, setDisplayedPlatform] =
        useState<TSubscriptionPagePlatformKey>(initialPlatform)
    const [displayedAppIndex, setDisplayedAppIndex] = useState(0)
    const [displayedEpoch, setDisplayedEpoch] = useState(0)

    const appsGridRef = useRef<HTMLDivElement | null>(null)
    const stageRef = useRef<HTMLDivElement | null>(null)
    const switchSeqRef = useRef(0)
    const activeAnimsRef = useRef<Animation[]>([])
    const shouldAnimateAppsRef = useRef(false)
    const shouldAnimateStepsRef = useRef(false)

    const cancelActiveAnims = () => {
        for (const anim of activeAnimsRef.current) {
            try {
                anim.cancel()
            } catch {
                // ignore already completed
            }
        }
        activeAnimsRef.current = []
    }

    useEffect(() => () => cancelActiveAnims(), [])

    const platformApps = platforms[selectedPlatform]!.apps
    const safeAppIndex = selectedAppIndex < platformApps.length ? selectedAppIndex : 0

    const displayedApps = platforms[displayedPlatform]!.apps
    const safeDisplayedAppIndex =
        displayedAppIndex < displayedApps.length ? displayedAppIndex : 0
    const selectedApp = displayedApps[safeDisplayedAppIndex] ?? displayedApps[0]

    // Animate newly mounted app cards on interactive platform switch (380ms, back.out(1.6), 45ms stagger)
    useLayoutEffect(() => {
        if (!shouldAnimateAppsRef.current) return
        shouldAnimateAppsRef.current = false
        if (prefersReducedMotion() || !appsGridRef.current) return

        const cards = Array.from(appsGridRef.current.querySelectorAll('[data-bento-anim="app"]'))
        for (const card of cards) {
            card.getAnimations().forEach((a) => a.cancel())
        }
        cards.forEach((card, idx) => {
            const anim = animateFrom(
                card,
                { opacity: 0, transform: 'translate3d(0, 10px, 0) scale(0.96)' },
                { duration: 380, delay: idx * 45, easing: EASE_BACK_OUT_16 }
            )
            if (anim) activeAnimsRef.current.push(anim)
        })
    }, [selectedPlatform])

    // Phase 2 (Enter): animate new step cards after displayed app updates (450ms, power3.out, 60ms stagger)
    useLayoutEffect(() => {
        if (!shouldAnimateStepsRef.current) return
        shouldAnimateStepsRef.current = false
        if (prefersReducedMotion() || !stageRef.current) return

        const steps = Array.from(stageRef.current.querySelectorAll('[data-bento-anim="step"]'))
        for (const step of steps) {
            step.getAnimations().forEach((a) => a.cancel())
        }
        steps.forEach((step, idx) => {
            const anim = animateFrom(
                step,
                { opacity: 0, transform: 'translate3d(0, 18px, 0) scale(0.97)' },
                { duration: 450, delay: idx * 60, easing: EASE_POWER3_OUT }
            )
            if (anim) activeAnimsRef.current.push(anim)
        })
    }, [displayedPlatform, displayedAppIndex, displayedEpoch])

    const triggerStepSwitch = (
        nextPlatform: TSubscriptionPagePlatformKey,
        nextAppIdx: number
    ) => {
        const seq = ++switchSeqRef.current
        const stageEl = stageRef.current
        const currentSteps = stageEl
            ? Array.from(stageEl.querySelectorAll('[data-bento-anim="step"]'))
            : []

        if (prefersReducedMotion() || currentSteps.length === 0) {
            shouldAnimateStepsRef.current = false
            setDisplayedPlatform(nextPlatform)
            setDisplayedAppIndex(nextAppIdx)
            setDisplayedEpoch((e) => e + 1)
            return
        }

        // Cancel any in-flight step animations so rapid clicks stay responsive and clean
        for (const step of currentSteps) {
            step.getAnimations().forEach((a) => a.cancel())
        }

        // Phase 1 (Exit): 200ms, y:-10, scale:0.985, opacity:0, power2.in, reverse stagger 30ms from end
        const exitAnims: Animation[] = []
        currentSteps.forEach((step, idx) => {
            const reverseIdx = currentSteps.length - 1 - idx
            const anim = animateTo(
                step,
                { opacity: 0, transform: 'translate3d(0, -10px, 0) scale(0.985)' },
                { duration: 200, delay: reverseIdx * 30, easing: EASE_POWER2_IN, fill: 'forwards' }
            )
            if (anim) {
                exitAnims.push(anim)
                activeAnimsRef.current.push(anim)
            }
        })

        Promise.allSettled(exitAnims.map((a) => a.finished)).then(() => {
            if (switchSeqRef.current !== seq) return
            shouldAnimateStepsRef.current = true
            setDisplayedPlatform(nextPlatform)
            setDisplayedAppIndex(nextAppIdx)
            setDisplayedEpoch((e) => e + 1)
        })
    }

    const availablePlatforms = (
        Object.entries(hasPlatformApps) as [TSubscriptionPagePlatformKey, boolean][]
    )
        .filter(([_, hasApps]) => hasApps)
        .map(([platformKey]) => {
            const platformConfig = platforms[platformKey]!
            return {
                value: platformKey,
                label: t(platformConfig.displayName),
                icon: getIconFromLibrary(platformConfig.svgIconKey, svgLibrary)
            }
        })

    const subscriptionUrl = constructSubscriptionUrl(
        window.location.href,
        subscription.user.shortUuid
    )

    const handleButtonClick = (button: TSubscriptionPageButtonConfig) => {
        vibrate('tap')
        let formattedUrl: string | undefined

        if (button.type === 'subscriptionLink' || button.type === 'copyButton') {
            formattedUrl = TemplateEngine.formatWithMetaInfo(button.link, {
                username: subscription.user.username,
                subscriptionUrl
            })
        }

        switch (button.type) {
            case 'copyButton': {
                if (!formattedUrl) return

                copy(formattedUrl)
                notifications.show({
                    title: t(baseTranslations.linkCopied),
                    message: t(baseTranslations.linkCopiedToClipboard),
                    color: 'rosePink'
                })
                break
            }
            case 'external': {
                window.open(button.link, '_blank', 'noopener,noreferrer')
                break
            }
            case 'subscriptionLink': {
                if (!formattedUrl) return

                window.open(formattedUrl, '_blank', 'noopener,noreferrer')
                break
            }
            default:
                break
        }
    }

    const renderBlockButtons = (
        buttons: TSubscriptionPageButtonConfig[],
        _variant: ButtonVariant
    ) => {
        if (buttons.length === 0) return null

        return (
            <div
                className={clsx(
                    classes.stepActions,
                    buttons.length > 1 ? classes.stepActionsMulti : classes.stepActionsSingle
                )}
            >
                {buttons.map((button, index) => {
                    const isPrimary = index === 0
                    const iconHtml = getIconFromLibrary(button.svgIconKey, svgLibrary)

                    return (
                        <button
                            className={clsx(
                                classes.actionBtn,
                                isPrimary ? classes.actionBtnPrimary : classes.actionBtnOutline
                            )}
                            key={index}
                            onClick={() => handleButtonClick(button)}
                            type="button"
                        >
                            {iconHtml && (
                                <span
                                    aria-hidden="true"
                                    className={classes.actionBtnIcon}
                                    dangerouslySetInnerHTML={{ __html: iconHtml }}
                                />
                            )}
                            <span>{t(button.text)}</span>
                        </button>
                    )
                })}
            </div>
        )
    }

    const getIcon = (iconKey: string) => getIconFromLibrary(iconKey, svgLibrary)

    const quickAddButton = selectedApp?.blocks
        .flatMap((block) => block.buttons)
        .find((button) => button.type === 'subscriptionLink')

    return (
        <section className={classes.install}>
            <div className={classes.installHead} data-bento-anim="install-head">
                <h2 className={classes.installTitle}>
                    {t(baseTranslations.installationGuideHeader)}
                </h2>
                {selectedApp && (
                    <span className={classes.stepCountBadge}>{selectedApp.blocks.length}</span>
                )}
            </div>

            {availablePlatforms.length > 1 && (
                <div
                    aria-label={t(baseTranslations.installationGuideHeader)}
                    className={classes.platTabs}
                    data-bento-anim="plat-tabs"
                    role="tablist"
                >
                    {availablePlatforms.map((opt) => {
                        const isActive = opt.value === selectedPlatform
                        return (
                            <button
                                aria-selected={isActive}
                                className={clsx(classes.plat, isActive && classes.platActive)}
                                key={opt.value}
                                onClick={(event) => {
                                    if (opt.value === selectedPlatform) return
                                    vibrate([80])
                                    event.currentTarget.scrollIntoView({
                                        block: 'nearest',
                                        inline: 'center',
                                        behavior: prefersReducedMotion() ? 'auto' : 'smooth'
                                    })
                                    shouldAnimateAppsRef.current = true
                                    setSelectedPlatform(opt.value)
                                    setSelectedAppIndex(0)
                                    triggerStepSwitch(opt.value, 0)
                                }}
                                role="tab"
                                type="button"
                            >
                                <span aria-hidden="true" className={classes.platCheck}>
                                    <IconCheck size={15} stroke={2.5} />
                                </span>
                                <span>{opt.label}</span>
                            </button>
                        )
                    })}
                </div>
            )}

            {platformApps.length > 0 && (
                <>
                    <div
                        className={clsx(
                            classes.appsGrid,
                            platformApps.length === 1 && classes.appsGridSingle,
                            platformApps.length === 2 && classes.appsGrid2,
                            platformApps.length === 3 && classes.appsGrid3
                        )}
                        ref={appsGridRef}
                    >
                        {platformApps.map((app: TSubscriptionPageAppConfig, index: number) => {
                            const isActive = index === safeAppIndex
                            const iconHtml = app.svgIconKey
                                ? getIconFromLibrary(app.svgIconKey, svgLibrary)
                                : undefined
                            const isOddTotal =
                                platformApps.length > 1 && platformApps.length % 2 === 1
                            const isLast = index === platformApps.length - 1
                            const isSecondToLast = index === platformApps.length - 2

                            return (
                                <button
                                    aria-pressed={isActive}
                                    className={clsx(
                                        classes.appCard,
                                        isActive && classes.appCardActive,
                                        isOddTotal && isLast && classes.appCardOddLast,
                                        !isOddTotal &&
                                            platformApps.length >= 2 &&
                                            isSecondToLast &&
                                            classes.appCardEvenLastPairFirst,
                                        !isOddTotal &&
                                            platformApps.length >= 2 &&
                                            isLast &&
                                            classes.appCardEvenLast
                                    )}
                                    data-bento-anim="app"
                                    key={`${selectedPlatform}-${app.name}-${index}`}
                                    onClick={() => {
                                        if (index === safeAppIndex) return
                                        vibrate('toggle')
                                        setSelectedAppIndex(index)
                                        triggerStepSwitch(selectedPlatform, index)
                                    }}
                                    type="button"
                                >
                                    <span aria-hidden="true" className={classes.appSel} />
                                    {app.featured && (
                                        <span aria-hidden="true" className={classes.featuredDot} />
                                    )}
                                    <span
                                        className={clsx(
                                            classes.appBadge,
                                            BADGE_TONES[index % BADGE_TONES.length]
                                        )}
                                    >
                                        {iconHtml ? (
                                            <span
                                                aria-hidden="true"
                                                className={classes.appBadgeSvg}
                                                dangerouslySetInnerHTML={{ __html: iconHtml }}
                                            />
                                        ) : (
                                            <span aria-hidden="true">
                                                {Array.from(app.name)[0]?.toUpperCase() ?? '•'}
                                            </span>
                                        )}
                                    </span>
                                    <span className={classes.appName}>{app.name}</span>
                                </button>
                            )
                        })}
                    </div>

                    {selectedApp && (
                        <div
                            className={classes.stage}
                            key={`${displayedPlatform}-${selectedApp.name}-${safeDisplayedAppIndex}-${displayedEpoch}`}
                            ref={stageRef}
                        >
                            <BlockRenderer
                                blocks={selectedApp.blocks}
                                currentLang={currentLang}
                                getIconFromLibrary={getIcon}
                                isMobile={isMobile}
                                renderBlockButtons={renderBlockButtons}
                                svgLibrary={svgLibrary}
                            />
                        </div>
                    )}
                </>
            )}

            {quickAddButton && (
                <div className={classes.fabWrap}>
                    <button
                        className={classes.fab}
                        data-bento-anim="fab"
                        onClick={() => handleButtonClick(quickAddButton)}
                        type="button"
                    >
                        <IconPlus size={20} stroke={2.5} />
                        <span>{t(quickAddButton.text)}</span>
                    </button>
                </div>
            )}
        </section>
    )
}
