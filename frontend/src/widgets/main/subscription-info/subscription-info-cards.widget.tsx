import { BentoProfileWidget } from './bento-profile.widget'

interface IProps {
    isMobile: boolean
}

export const SubscriptionInfoCardsWidget = ({ isMobile: _ }: IProps) => {
    return <BentoProfileWidget />
}
