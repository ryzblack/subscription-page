import { BentoProfileWidget } from './bento-profile.widget'

interface IProps {
    isMobile: boolean
}

export const SubscriptionInfoCollapsedWidget = ({ isMobile: _ }: IProps) => {
    return <BentoProfileWidget collapsible />
}
