import { createAuthClient } from 'better-auth/client'
import { keepDraft, openCourse, takeDraft } from './course-draft'

// 연결이 끊겨도 던지지 않고 error로 받는다.
export const authClient = createAuthClient({
  fetchOptions: { customFetchImpl: (input, init) => fetch(input, init).catch(() => Response.error()) },
})

/** 구글은 앱 안에 든 브라우저의 로그인을 막는다. Barcelona는 Threads, wv는 안드로이드 앱에 든 웹뷰다. */
export const isInAppBrowser = (userAgent: string) => /KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(inapp|Line\/|Barcelona|DaumApps|; wv\)/i.test(userAgent)

export const IN_APP = '이 화면에서는 구글 로그인이 되지 않습니다. 메뉴에서 다른 브라우저로 열어 주세요.'

/** 펼친 코스를 맡겨 두고 구글로 보낸다. 보내지 못했으면 이유를 돌려준다. */
export async function signInWithGoogle(callbackURL: string, errorCallbackURL = callbackURL): Promise<string | null> {
  if (isInAppBrowser(navigator.userAgent)) return IN_APP
  const storage = () => window.sessionStorage
  if (openCourse.current && !keepDraft(storage, openCourse.current, Date.now())) return '이 브라우저에서는 로그인한 뒤 코스를 다시 만들어야 합니다.'
  const { error } = await authClient.signIn.social({ provider: 'google', callbackURL, errorCallbackURL })
  if (!error) {
    // 구글 화면이 뜨기 전까지는 더 고칠 수 있다. 떠날 때의 코스로 바꿔 맡긴다.
    window.addEventListener('pagehide', () => { if (openCourse.current) keepDraft(storage, openCourse.current, Date.now()) }, { once: true })
    return null
  }
  takeDraft(storage, Date.now())
  return '지금은 로그인할 수 없습니다. 잠시 뒤 다시 눌러 주세요.'
}
