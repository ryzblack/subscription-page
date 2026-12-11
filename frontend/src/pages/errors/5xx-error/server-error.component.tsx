import { useNavigate } from 'react-router'

import classes from './ServerError.module.css'

export function ErrorPageComponent() {
    const navigate = useNavigate()

    const handleRefresh = () => {
        navigate(0)
    }

    return (
        <div className={classes.root}>
            <div className={classes.card}>
                <div className={classes.label}>500</div>
                <h1 className={classes.title}>Something bad just happened...</h1>
                <p className={classes.description}>Try to refresh the page.</p>
                <button className={classes.refreshBtn} onClick={handleRefresh} type="button">
                    Refresh the page
                </button>
            </div>
        </div>
    )
}
