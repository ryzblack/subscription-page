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
import { useState } from 'react'

import { useTranslation } from '@shared/hooks'
import { getIconFromLibrary } from '@shared/utils/config-parser'
import { constructSubscriptionUrl } from '@shared/utils/construct-subscription-url'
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

    const [hasInteracted, setHasInteracted] = useState(false)
    const [selectedAppIndex, setSelectedAppIndex] = useState(0)
    const [selectedPlatform, setSelectedPlatform] = useState<TSubscriptionPagePlatformKey>(() => {
        if (platform && hasPlatformApps[platform]) {
            return platform
        }

        const firstAvailable = (
            Object.keys(hasPlatformApps) as TSubscriptionPagePlatformKey[]
        ).find((key) => hasPlatformApps[key])
        return firstAvailable!
    })

    const platformApps = platforms[selectedPlatform]!.apps
    const safeAppIndex = selectedAppIndex < platformApps.length ? selectedAppIndex : 0
    const selectedApp = platformApps[safeAppIndex] ?? platformApps[0]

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
            <div className={classes.installHead}>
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
                    role="tablist"
                >
                    {availablePlatforms.map((opt) => {
                        const isActive = opt.value === selectedPlatform
                        return (
                            <button
                                aria-selected={isActive}
                                className={clsx(classes.plat, isActive && classes.platActive)}
                                key={opt.value}
                                onClick={() => {
                                    vibrate([80])
                                    setHasInteracted(true)
                                    setSelectedPlatform(opt.value)
                                    setSelectedAppIndex(0)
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
                                    key={`${selectedPlatform}-${app.name}-${index}`}
                                    onClick={() => {
                                        vibrate('toggle')
                                        setHasInteracted(true)
                                        setSelectedAppIndex(index)
                                    }}
                                    style={{
                                        animationDelay: hasInteracted
                                            ? `${index * 45}ms`
                                            : `${550 + index * 70}ms`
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
                            className={clsx(
                                classes.stage,
                                hasInteracted ? classes.stageSwitch : classes.stageInitial
                            )}
                            key={`${selectedPlatform}-${selectedApp.name}-${safeAppIndex}`}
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
