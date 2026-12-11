import { ThemeIcon } from '@mantine/core'

import { ColorGradientStyle } from '@shared/utils/config-parser'

import classes from './theme-icon.module.css'

interface IProps {
    getIconFromLibrary: (iconKey: string) => string
    gradientStyle: ColorGradientStyle
    isMobile: boolean
    svgIconColor: string
    svgIconKey: string
}

export const ThemeIconShared = (props: IProps) => {
    const { isMobile, svgIconColor, gradientStyle, svgIconKey, getIconFromLibrary } = props

    return (
        <ThemeIcon
            color={svgIconColor}
            radius="xl"
            size={isMobile ? 36 : 44}
            style={{
                background: gradientStyle.background,
                border: gradientStyle.border,
                boxShadow: gradientStyle.boxShadow,
                flexShrink: 0
            }}
            variant="light"
        >
            <span
                className={classes.iconWrap}
                dangerouslySetInnerHTML={{
                    __html: getIconFromLibrary(svgIconKey)
                }}
            />
        </ThemeIcon>
    )
}
