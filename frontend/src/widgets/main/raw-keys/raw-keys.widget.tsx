import { CopyButton, Group, ScrollArea, Stack, Text } from '@mantine/core'
import { modals } from '@mantine/modals'
import { IconCheck, IconCopy, IconKey, IconQrcode } from '@tabler/icons-react'
import clsx from 'clsx'
import { renderSVG } from 'uqr'

import { useTranslation } from '@shared/hooks'
import { vibrate } from '@shared/utils/vibrate'

import { useSubscription } from '@entities/subscription-info-store'

import classes from './raw-keys.module.css'

interface ParsedLink {
    fullLink: string
    name: string
}

const parseLinks = (links: string[]): ParsedLink[] => {
    return links.map((link) => {
        const hashIndex = link.lastIndexOf('#')
        let name = 'Unknown'

        if (hashIndex !== -1) {
            const encodedName = link.substring(hashIndex + 1)
            try {
                name = decodeURIComponent(encodedName)
            } catch {
                name = encodedName
            }
        }

        return {
            name,
            fullLink: link
        }
    })
}

interface IProps {
    isMobile: boolean
}

export const RawKeysWidget = ({ isMobile }: IProps) => {
    const { t, baseTranslations } = useTranslation()
    const subscription = useSubscription()

    if (subscription.links.length === 0) return null

    const parsedLinks = parseLinks(subscription.links)

    const handleShowQr = (link: ParsedLink) => {
        const qrCode = renderSVG(link.fullLink, {
            whiteColor: '#f7edf0',
            blackColor: '#080808'
        })

        modals.open({
            centered: true,
            title: link.name,
            classNames: {
                content: classes.modalContent,
                header: classes.modalHeader,
                title: classes.modalTitle
            },
            children: (
                <Stack align="center" gap="md" pb="sm">
                    <div className={classes.qrFrame}>
                        <img
                            alt={link.name}
                            className={classes.qrImage}
                            src={`data:image/svg+xml;utf8,${encodeURIComponent(qrCode)}`}
                        />
                    </div>
                    <Text c="dimmed" size="sm" ta="center">
                        {t(baseTranslations.scanToImport)}
                    </Text>
                </Stack>
            )
        })
    }

    return (
        <section className={classes.card}>
            <div className={classes.headerRow}>
                <h3 className={classes.headerTitle}>{t(baseTranslations.connectionKeysHeader)}</h3>
                {parsedLinks.length > 1 && (
                    <span className={classes.countBadge}>{parsedLinks.length}</span>
                )}
            </div>

            <ScrollArea.Autosize mah={300} scrollbars="y">
                <Stack gap={6}>
                    {parsedLinks.map((link, index) => (
                        <div className={classes.keyBox} key={index}>
                            <div className={classes.keyRow}>
                                <div className={classes.keyInfo}>
                                    <IconKey
                                        className={classes.keyIcon}
                                        size={isMobile ? 16 : 18}
                                        stroke={1.9}
                                    />
                                    <span className={classes.keyName} title={link.name}>
                                        {link.name}
                                    </span>
                                </div>

                                <Group gap={6} wrap="nowrap">
                                    <CopyButton value={link.fullLink}>
                                        {({ copied, copy }) => (
                                            <button
                                                aria-label={t(baseTranslations.copyLink)}
                                                className={clsx(
                                                    classes.iconBtn,
                                                    copied && classes.iconBtnCopied
                                                )}
                                                onClick={() => {
                                                    vibrate('drop')
                                                    copy()
                                                }}
                                                type="button"
                                            >
                                                {copied ? (
                                                    <IconCheck size={16} stroke={2.2} />
                                                ) : (
                                                    <IconCopy size={16} stroke={1.9} />
                                                )}
                                            </button>
                                        )}
                                    </CopyButton>

                                    <button
                                        aria-label={t(baseTranslations.scanToImport)}
                                        className={classes.iconBtn}
                                        onClick={() => {
                                            vibrate('tap')
                                            handleShowQr(link)
                                        }}
                                        type="button"
                                    >
                                        <IconQrcode size={16} stroke={1.9} />
                                    </button>
                                </Group>
                            </div>
                        </div>
                    ))}
                </Stack>
            </ScrollArea.Autosize>
        </section>
    )
}
