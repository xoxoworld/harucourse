import { useState, type MouseEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { loadSdk } from './kakao-sdk'

type Props = { children: string; map: RefObject<HTMLElement | null>; onLoad: () => void }

/** 지도를 불러오지 못했을 때 지도 자리에 놓는다. 받을 때까지 버튼을 남겨 두어, 또 실패해도 초점을 잃지 않는다. */
export function MapFailed({ children, map, onLoad }: Props) {
  const [trying, setTrying] = useState(false)

  async function retry({ currentTarget }: MouseEvent) {
    if (trying) return
    setTrying(true)
    try {
      await loadSdk()
    } catch {
      return setTrying(false)
    }
    const here = currentTarget === document.activeElement
    flushSync(onLoad)
    if (here) map.current?.focus()
  }

  return (
    <div className="notice">
      <p role="status">{trying ? '지도를 불러오고 있습니다.' : children}</p>
      <button type="button" aria-disabled={trying} onClick={retry}>지도 다시 불러오기</button>
    </div>
  )
}
