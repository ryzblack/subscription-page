import { createTheme } from '@mantine/core'

import components from './overrides'

export const theme = createTheme({
    components,
    cursorType: 'pointer',
    fontFamily:
        'Urbanist, Onest, Vazirmatn, Apple Color Emoji, Noto Sans SC, Twemoji Country Flags, system-ui, -apple-system, Segoe UI, sans-serif',
    fontFamilyMonospace: 'Fira Mono, ui-monospace, SFMono-Regular, Menlo, monospace',
    breakpoints: {
        xs: '25em',
        sm: '30em',
        md: '48em',
        lg: '64em',
        xl: '80em',
        '2xl': '96em',
        '3xl': '120em',
        '4xl': '160em'
    },
    scale: 1,
    fontSmoothing: true,
    focusRing: 'auto',
    white: '#f7edf0',
    black: '#080808',
    colors: {
        dark: [
            '#f7edf0',
            '#c9b5bc',
            '#8e7a81',
            '#6c5860',
            '#3a2e33',
            '#272024',
            '#1d181b',
            '#141214',
            '#0d0a0c',
            '#080808'
        ],
        rosePink: [
            '#ffe8ef',
            '#ffcedc',
            '#ff9eb8',
            '#ff6c96',
            '#f94a7b',
            '#f1396b',
            '#d92458',
            '#b01a47',
            '#7d1738',
            '#4a0c21'
        ],
        pink: [
            '#ffe8ef',
            '#ffcedc',
            '#ff9eb8',
            '#ff6c96',
            '#f94a7b',
            '#f1396b',
            '#d92458',
            '#b01a47',
            '#7d1738',
            '#4a0c21'
        ],
        blue: [
            '#e0dcff',
            '#c3bcff',
            '#9c92ff',
            '#7b6eff',
            '#5e4ff5',
            '#4738d9',
            '#3629ad',
            '#291f85',
            '#1f1b3a',
            '#141126'
        ],
        green: [
            '#d8fbe6',
            '#c4f5d8',
            '#8ee8b5',
            '#57d690',
            '#2ec072',
            '#1f9d5a',
            '#177c47',
            '#125c36',
            '#122e21',
            '#072115'
        ],
        yellow: [
            '#fff4d6',
            '#ffe4a3',
            '#ffd06e',
            '#f7b63b',
            '#df981d',
            '#b5760e',
            '#8a5609',
            '#633c07',
            '#3d2408',
            '#291704'
        ],
        orange: [
            '#ffefe0',
            '#ffe0c2',
            '#ffc08a',
            '#fb923c',
            '#e3711e',
            '#be550e',
            '#943e09',
            '#6b2c08',
            '#3d2408',
            '#291704'
        ]
    },
    primaryShade: 5,
    primaryColor: 'rosePink',
    autoContrast: true,
    luminanceThreshold: 0.3,
    headings: {
        fontFamily:
            'Urbanist, Onest, Vazirmatn, Apple Color Emoji, Noto Sans SC, system-ui, sans-serif',
        fontWeight: '700'
    },
    defaultRadius: 'md'
})
