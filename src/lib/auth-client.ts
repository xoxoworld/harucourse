import { createAuthClient } from 'better-auth/client'

export const authClient = createAuthClient()

/** 구글은 앱 안에 든 브라우저의 로그인을 막는다. */
export const isInAppBrowser = (userAgent: string) => /KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(inapp|Line\//i.test(userAgent)

export const IN_APP = '이 화면에서는 구글 로그인이 되지 않습니다. 메뉴에서 다른 브라우저로 열어 주세요.'

/** 구글로 보낸다. 보내지 못했으면 이유를 돌려준다. */
export async function signInWithGoogle(callbackURL: string, errorCallbackURL = callbackURL): Promise<string | null> {
  if (isInAppBrowser(navigator.userAgent)) return IN_APP
  const { error } = await authClient.signIn.social({ provider: 'google', callbackURL, errorCallbackURL })
  return error && '지금은 로그인할 수 없습니다. 잠시 뒤 다시 눌러 주세요.'
}
