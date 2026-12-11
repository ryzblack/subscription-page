import { Menu, Text, useDirection } from '@mantine/core'
import { getLanguageInfo, TSubscriptionPageLanguageCode } from '@remnawave/subscription-page-types'
import { IconLanguage } from '@tabler/icons-react'
import { useEffect } from 'react'

import { vibrate } from '@shared/utils/vibrate'

import classes from './language-picker.module.css'

interface IProps {
    currentLang: TSubscriptionPageLanguageCode
    locales: TSubscriptionPageLanguageCode[]
    onLanguageChange: (lang: TSubscriptionPageLanguageCode) => void
}

export function LanguagePicker(props: IProps) {
    const { locales, currentLang, onLanguageChange } = props

    const { toggleDirection, dir } = useDirection()

    useEffect(() => {
        document.documentElement.lang = currentLang
        if (currentLang === 'fa' && dir === 'ltr') {
            toggleDirection()
        }
        if (currentLang !== 'fa' && dir === 'rtl') {
            toggleDirection()
        }
    }, [currentLang])

    const changeLanguage = (value: TSubscriptionPageLanguageCode) => {
        onLanguageChange(value)
    }

    const items = locales.map((item) => {
        const localeInfo = getLanguageInfo(item)
        if (!localeInfo) return null
        return (
            <Menu.Item
                className={item === currentLang ? classes.itemActive : undefined}
                key={item}
                leftSection={<Text>{localeInfo.emoji}</Text>}
                onClick={() => {
                    vibrate('doubleTap')
                    changeLanguage(item)
                }}
            >
                {localeInfo.nativeName}
            </Menu.Item>
        )
    })

    if (locales.length === 1) return null

    return (
        <Menu position="bottom-end" width={164} withArrow={false} withinPortal>
            <Menu.Target>
                <button aria-label="Language" className={classes.trigger} type="button">
                    <IconLanguage size={20} stroke={1.9} />
                </button>
            </Menu.Target>
            <Menu.Dropdown mah={260} style={{ overflowY: 'auto' }}>
                {items}
            </Menu.Dropdown>
        </Menu>
    )
}
