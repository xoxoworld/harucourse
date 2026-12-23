import { useEffect, useEffectEvent, useRef } from 'react'
import { signInWithGoogle } from '../lib/auth-client'

/** 구글로 넘어가는 동안 기다리라고 알리고, 가지 못했으면 이유를 알린다. */
export function useGoogleSignIn(setSaid: (text: string) => void) {
  const busy = useRef(false)

  // 구글에서 뒤로 와 화면이 그대로 살아나면 기다리라는 말도 남아 있다.
  const clear = useEffectEvent((event: PageTransitionEvent) => { if (event.persisted) setSaid('') })
  useEffect(() => {
    const back = (event: PageTransitionEvent) => clear(event)
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])

  return async (callbackURL: string, errorCallbackURL?: string) => {
    if (busy.current) return
    busy.current = true
    setSaid('구글로 가고 있습니다.')
    const failed = await signInWithGoogle(callbackURL, errorCallbackURL)
    busy.current = false
    if (failed) setSaid(failed)
  }
}
