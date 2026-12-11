import { BentoProfileWidget } from './bento-profile.widget'

interface IProps {
    isMobile: boolean
}

export const SubscriptionInfoExpandedWidget = ({ isMobile: _ }: IProps) => {
    return <BentoProfileWidget />
}
