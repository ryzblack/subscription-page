import { TSubscriptionPagePlatformKey } from '@remnawave/subscription-page-types'
import {
    AccordionBlockRenderer,
    CardsBlockRenderer,
    InstallationGuideConnector,
    MinimalBlockRenderer,
    RawKeysWidget,
    SubscriptionInfoCardsWidget,
    SubscriptionInfoCollapsedWidget,
    SubscriptionInfoExpandedWidget,
    SubscriptionLinkWidget,
    TimelineBlockRenderer
} from '@widgets/main'
import clsx from 'clsx'
import { useLayoutEffect, useRef, useState } from 'react'

import { Page } from '@shared/ui'
import { LanguagePicker } from '@shared/ui/language-picker/language-picker.shared'
import { runPageEntranceChoreography } from '@shared/utils/motion/bento-motion'

import { useAppConfig, useAppConfigStoreActions, useCurrentLang } from '@entities/app-config-store'

import classes from './main.page.module.css'

interface IMainPageComponentProps {
    isMobile: boolean
    platform: TSubscriptionPagePlatformKey | undefined
}

const BLOCK_RENDERERS = {
    cards: CardsBlockRenderer,
    timeline: TimelineBlockRenderer,
    accordion: AccordionBlockRenderer,
    minimal: MinimalBlockRenderer
} as const

const SUBSCRIPTION_INFO_BLOCK_RENDERERS = {
    cards: SubscriptionInfoCardsWidget,
    collapsed: SubscriptionInfoCollapsedWidget,
    expanded: SubscriptionInfoExpandedWidget,
    hidden: null
} as const

export const MainPageComponent = ({ isMobile, platform }: IMainPageComponentProps) => {
    const config = useAppConfig()
    const currentLang = useCurrentLang()
    const { setLanguage } = useAppConfigStoreActions()
    const [logoFailed, setLogoFailed] = useState(false)
    const pageShellRef = useRef<HTMLDivElement | null>(null)

    useLayoutEffect(() => {
        if (!pageShellRef.current) return
        return runPageEntranceChoreography(pageShellRef.current)
    }, [])

    const brandName = config.brandingSettings.title
    let hasCustomLogo = Boolean(config.brandingSettings.logoUrl) && !logoFailed

    if (hasCustomLogo) {
        if (config.brandingSettings.logoUrl.includes('docs.rw')) {
            hasCustomLogo = false
        }
    }

    const hasPlatformApps: Record<TSubscriptionPagePlatformKey, boolean> = {
        ios: Boolean(config.platforms.ios?.apps.length),
        android: Boolean(config.platforms.android?.apps.length),
        linux: Boolean(config.platforms.linux?.apps.length),
        macos: Boolean(config.platforms.macos?.apps.length),
        windows: Boolean(config.platforms.windows?.apps.length),
        androidTV: Boolean(config.platforms.androidTV?.apps.length),
        appleTV: Boolean(config.platforms.appleTV?.apps.length)
    }

    const atLeastOnePlatformApp = Object.values(hasPlatformApps).some((value) => value)

    const SubscriptionInfoBlockRenderer =
        SUBSCRIPTION_INFO_BLOCK_RENDERERS[config.uiConfig.subscriptionInfoBlockType]

    return (
        <Page>
            <div className={classes.pageShell} ref={pageShellRef}>
                <header className={classes.topbar} data-bento-anim="topbar">
                    <div className={classes.brandGroup}>
                        <div
                            className={clsx(
                                classes.brandMark,
                                hasCustomLogo && classes.brandMarkCustom
                            )}
                        >
                            {hasCustomLogo ? (
                                <img
                                    alt={brandName}
                                    className={classes.brandLogoImg}
                                    onError={() => setLogoFailed(true)}
                                    src={config.brandingSettings.logoUrl}
                                />
                            ) : (
                                <>
                                    <i aria-hidden="true" className={classes.eqBar} />
                                    <i aria-hidden="true" className={classes.eqBar} />
                                    <i aria-hidden="true" className={classes.eqBar} />
                                    <i aria-hidden="true" className={classes.eqBar} />
                                </>
                            )}
                        </div>
                        <h1 className={classes.brandName}>{brandName}</h1>
                    </div>

                    <div className={classes.topbarActions}>
                        <SubscriptionLinkWidget
                            hideGetLink={config.baseSettings.hideGetLinkButton}
                            supportUrl={config.brandingSettings.supportUrl}
                        />
                        <LanguagePicker
                            currentLang={currentLang}
                            locales={config.locales}
                            onLanguageChange={setLanguage}
                        />
                    </div>
                </header>

                <div
                    className={clsx(
                        classes.shell,
                        !SubscriptionInfoBlockRenderer && classes.shellSingle
                    )}
                >
                    {SubscriptionInfoBlockRenderer && (
                        <aside className={classes.sideCol}>
                            <SubscriptionInfoBlockRenderer isMobile={isMobile} />
                        </aside>
                    )}

                    <div className={classes.mainCol}>
                        {atLeastOnePlatformApp && (
                            <InstallationGuideConnector
                                BlockRenderer={
                                    BLOCK_RENDERERS[config.uiConfig.installationGuidesBlockType]
                                }
                                hasPlatformApps={hasPlatformApps}
                                isMobile={isMobile}
                                platform={platform}
                            />
                        )}
                    </div>
                </div>

                <div className={classes.rawKeysWrap}>
                    <RawKeysWidget isMobile={isMobile} />
                </div>
            </div>
        </Page>
    )
}
