import { useClipboard } from '@mantine/hooks'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import {
    IconBrandDiscord,
    IconBrandTelegram,
    IconBrandVk,
    IconCopy,
    IconLink,
    IconMessageChatbot
} from '@tabler/icons-react'
import { renderSVG } from 'uqr'

import { useTranslation } from '@shared/hooks'
import { constructSubscriptionUrl } from '@shared/utils/construct-subscription-url'
import { vibrate } from '@shared/utils/vibrate'

import { useSubscription } from '@entities/subscription-info-store'

import classes from './subscription-link.module.css'

interface IProps {
    hideGetLink: boolean
    supportUrl: string
}

export const SubscriptionLinkWidget = ({ supportUrl, hideGetLink }: IProps) => {
    const { t, baseTranslations } = useTranslation()
    const subscription = useSubscription()
    const clipboard = useClipboard({ timeout: 10000 })

    const subscriptionUrl = constructSubscriptionUrl(
        window.location.href,
        subscription.user.shortUuid
    )

    const handleCopy = () => {
        vibrate('drop')
        notifications.show({
            title: t(baseTranslations.linkCopied),
            message: t(baseTranslations.linkCopiedToClipboard),
            color: 'rosePink'
        })
        clipboard.copy(subscriptionUrl)
    }

    const renderSupportLink = (url: string) => {
        const iconConfig = {
            't.me': { icon: IconBrandTelegram },
            'discord.com': { icon: IconBrandDiscord },
            'vk.com': { icon: IconBrandVk }
        }

        const matchedPlatform = Object.entries(iconConfig).find(([domain]) => url.includes(domain))

        const Icon = matchedPlatform ? matchedPlatform[1].icon : IconMessageChatbot

        return (
            <a
                aria-label="Support"
                className={classes.btnIcon}
                href={url}
                rel="noopener noreferrer"
                target="_blank"
            >
                <Icon size={20} stroke={1.9} />
            </a>
        )
    }

    const handleGetLink = () => {
        vibrate('tap')

        const subscriptionQrCode = renderSVG(subscriptionUrl, {
            whiteColor: '#f7edf0',
            blackColor: '#080808'
        })

        modals.open({
            centered: true,
            title: t(baseTranslations.getLink),
            classNames: {
                content: classes.modalContent,
                header: classes.modalHeader,
                title: classes.modalTitle,
                body: classes.modalBody
            },
            children: (
                <div className={classes.sheetStack}>
                    <div className={classes.qrFrame}>
                        <img
                            alt={t(baseTranslations.scanQrCode)}
                            className={classes.qrImage}
                            src={`data:image/svg+xml;utf8,${encodeURIComponent(subscriptionQrCode)}`}
                        />
                    </div>

                    <div className={classes.qrCaption}>
                        <p className={classes.qrCaptionTitle}>{t(baseTranslations.scanQrCode)}</p>
                        <p className={classes.qrCaptionDesc}>
                            {t(baseTranslations.scanQrCodeDescription)}
                        </p>
                    </div>

                    <div className={classes.linkBox}>{subscriptionUrl}</div>

                    <div className={classes.modalActions}>
                        <button className={classes.btnPrimary} onClick={handleCopy} type="button">
                            <IconCopy size={18} stroke={2} />
                            <span>{t(baseTranslations.copyLink)}</span>
                        </button>
                    </div>
                </div>
            )
        })
    }

    return (
        <div className={classes.actions}>
            {!hideGetLink && (
                <button
                    aria-label={t(baseTranslations.getLink)}
                    className={classes.btnTonal}
                    onClick={handleGetLink}
                    type="button"
                >
                    <IconLink size={18} stroke={2} />
                    <span className={classes.btnLabel}>{t(baseTranslations.getLink)}</span>
                </button>
            )}

            {supportUrl !== '' && renderSupportLink(supportUrl)}
        </div>
    )
}
