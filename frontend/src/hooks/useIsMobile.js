import { useState, useEffect } from 'react'

const MOBILE_BREAKPOINT = 768

export default function useIsMobile(breakpoint = MOBILE_BREAKPOINT) {
    const [isMobile, setIsMobile] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth <= breakpoint : false
    )

    useEffect(() => {
        const mql = window.matchMedia(`(max-width: ${breakpoint}px)`)
        const handler = (e) => setIsMobile(e.matches)

        mql.addEventListener('change', handler)
        setIsMobile(mql.matches)

        return () => mql.removeEventListener('change', handler)
    }, [breakpoint])

    return isMobile
}
