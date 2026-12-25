'use client'

import { useRouter } from 'next/navigation'
import { useId, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

const never = () => () => {}

export function CourseControls({ id, title, shareId: first }: { id: string; title: string; shareId: string | null }) {
  const router = useRouter()
  const [shareId, setShareId] = useState(first)
  // 묻다가 그만두면(false) 다시 나온 버튼으로 초점이 돌아온다.
  const [asking, setAsking] = useState<boolean | null>(null)
  const warning = useId()
  const [said, setSaid] = useState('')
  // 공유 창이 없는 브라우저에서는 복사만 보여 준다.
  const canSend = useSyncExternalStore(never, () => Boolean(navigator.share), () => false)
  const busy = useRef(false)
  const address = useRef<HTMLInputElement>(null)
  const shareButton = useRef<HTMLButtonElement>(null)

  async function send(method: 'PUT' | 'DELETE', path: string, done: (body: { shareId: string | null } | null) => void) {
    if (busy.current) return
    busy.current = true
    try {
      const response = await fetch(`/api/saved/${id}${path}`, { method })
      const body = response.status === 204 ? null : await response.json()
      if (response.ok) done(body)
      else setSaid(body.message)
    } catch {
      setSaid('연결을 확인하고 다시 눌러 주세요.')
    } finally {
      busy.current = false
    }
  }

  const share = (on: boolean) => send(on ? 'PUT' : 'DELETE', '/share', (body) => {
    // 누른 버튼이 사라지므로 새로 나온 것으로 초점을 옮긴다.
    flushSync(() => {
      setShareId(body!.shareId)
      setSaid(on ? '공유 링크를 만들었습니다. 주소를 아는 누구나 볼 수 있습니다.' : '공유를 껐습니다. 이제 그 주소로 볼 수 없습니다.')
    })
    ;(on ? address : shareButton).current?.focus()
    // 받아 둔 목록의 "공유 중"도 바꾼다.
    router.refresh()
  })

  async function copy() {
    try {
      await navigator.clipboard.writeText(address.current!.value)
      setSaid('복사했습니다.')
    } catch {
      address.current!.select()
      setSaid('복사하지 못했습니다. 선택된 주소를 직접 복사해 주세요.')
    }
  }

  async function sendLink() {
    setSaid('')
    try {
      await navigator.share({ title, url: address.current!.value })
    } catch (error) {
      // 공유 창을 그냥 닫았거나 이미 떠 있는 것은 실패가 아니다.
      if (!['AbortError', 'InvalidStateError'].includes((error as Error).name)) setSaid('공유 창을 열지 못했습니다. 주소를 복사해 보내 주세요.')
    }
  }

  const remove = () => send('DELETE', '', () => {
    router.push('/courses')
    router.refresh()
  })

  return (
    <section className="controls" aria-label="코스 관리">
      {shareId ? (
        <>
          {/* 서버는 앱 주소를 모르므로 브라우저에서 채운다. 사파리는 select()를 부르면 초점이 간 칸으로 화면을 옮기지 않는다. */}
          <label>공유 주소<input ref={address} readOnly suppressHydrationWarning value={`${typeof window === 'undefined' ? '' : window.location.origin}/s/${shareId}`} onFocus={({ target }) => { target.select(); target.scrollIntoView({ block: 'nearest' }) }} /></label>
          <p>
            {canSend && <button type="button" onClick={sendLink}>보내기</button>}
            <button type="button" onClick={copy}>복사</button>
            <button type="button" onClick={() => share(false)}>공유 끄기</button>
          </p>
        </>
      ) : (
        <button ref={shareButton} type="button" onClick={() => share(true)}>공유 링크 만들기</button>
      )}
      {asking ? (
        <div className="danger">
          <p id={warning}>{`${shareId ? '공유한 주소로도 볼 수 없게 됩니다. ' : ''}삭제하면 되돌릴 수 없습니다.`}</p>
          <button type="button" className="destroy" aria-describedby={warning} onClick={remove}>코스 삭제</button>
          <button type="button" autoFocus onClick={() => setAsking(false)}>그만두기</button>
        </div>
      ) : (
        <button type="button" autoFocus={asking === false} onClick={() => setAsking(true)}>삭제</button>
      )}
      <div className="said"><p role="status">{said}</p></div>
    </section>
  )
}
