import { TSubscriptionPageBlockConfig } from '@remnawave/subscription-page-types'
import clsx from 'clsx'

import { getLocalizedText } from '@shared/utils/config-parser'

import { IBlockRendererProps } from '../renderer-block.interface'
import classes from './cards-block.module.css'

type StepTone = 'add' | 'connect' | 'extra' | 'help' | 'install'

function resolveStepTone(
    block: TSubscriptionPageBlockConfig,
    index: number,
    total: number
): StepTone {
    const hasSubLink = block.buttons.some((button) => button.type === 'subscriptionLink')
    if (hasSubLink) return 'add'

    if (index === 0) return 'install'

    const isLast = index === total - 1
    if (
        (isLast && block.buttons.length === 0) ||
        block.svgIconColor === 'green' ||
        block.svgIconColor === 'teal'
    ) {
        return 'connect'
    }

    if (
        block.svgIconColor === 'violet' ||
        block.svgIconColor === 'indigo' ||
        block.svgIconColor === 'yellow' ||
        block.svgIconColor === 'orange'
    ) {
        return 'extra'
    }

    return 'help'
}

const TONE_META: Record<StepTone, { cardClass: string; iconClass: string; shapeClass?: string }> = {
    install: {
        cardClass: classes.toneInstall,
        iconClass: classes.iconFlower,
        shapeClass: classes.shapeTopRight
    },
    add: {
        cardClass: classes.toneAdd,
        iconClass: classes.iconPuffy,
        shapeClass: classes.shapeBottomRight
    },
    help: {
        cardClass: classes.toneHelp,
        iconClass: classes.iconGem
    },
    connect: {
        cardClass: classes.toneConnect,
        iconClass: classes.iconClover,
        shapeClass: classes.shapeTopRight
    },
    extra: {
        cardClass: classes.toneExtra,
        iconClass: classes.iconSunny,
        shapeClass: classes.shapeTopRight
    }
}

export const CardsBlockRenderer = ({
    blocks,
    currentLang,
    renderBlockButtons,
    getIconFromLibrary
}: IBlockRendererProps) => {
    const isMulti = blocks.length >= 2
    const isOddCount = blocks.length % 2 === 1

    return (
        <div className={clsx(classes.stepsGrid, isMulti && classes.stepsGridMulti)}>
            {blocks.map((block, index) => {
                const tone = resolveStepTone(block, index, blocks.length)
                const meta = TONE_META[tone]
                const iconHtml = getIconFromLibrary(block.svgIconKey)
                const isLast = index === blocks.length - 1
                const isBottomRowEvenLeft = !isOddCount && index === blocks.length - 2
                const isBottomRowEvenRight = !isOddCount && isLast
                const isFullSpanLast = isMulti && isOddCount && isLast

                return (
                    <article
                        className={clsx(
                            classes.step,
                            meta.cardClass,
                            isBottomRowEvenLeft && classes.stepBottomLeft,
                            isBottomRowEvenRight && classes.stepBottomRight,
                            isFullSpanLast && classes.stepFullSpan
                        )}
                        key={index}
                        style={{
                            animationDelay: `calc(var(--bento-step-base-delay, 0ms) + ${index * 80}ms)`
                        }}
                    >
                        {meta.shapeClass && (
                            <div
                                aria-hidden="true"
                                className={clsx(classes.stepShape, meta.shapeClass)}
                            />
                        )}

                        <div className={clsx(classes.stepIcon, meta.iconClass)}>
                            {iconHtml && (
                                <span
                                    aria-hidden="true"
                                    className={classes.stepIconSvg}
                                    dangerouslySetInnerHTML={{ __html: iconHtml }}
                                />
                            )}
                        </div>

                        <div className={classes.stepBody}>
                            <h3
                                className={classes.stepTitle}
                                dangerouslySetInnerHTML={{
                                    __html: getLocalizedText(block.title, currentLang)
                                }}
                            />

                            <p
                                className={classes.stepDesc}
                                dangerouslySetInnerHTML={{
                                    __html: getLocalizedText(block.description, currentLang)
                                }}
                            />

                            {renderBlockButtons(block.buttons, 'light')}
                        </div>
                    </article>
                )
            })}
        </div>
    )
}
