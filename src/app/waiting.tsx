import { useLayoutEffect, useRef, type RefObject } from 'react'

export const STOPPED = '그만두었습니다. 오늘 만들 수 있는 횟수는 줄었을 수 있습니다.'

/** AI를 기다리는 동안 보여 준다. 글은 부르는 쪽의 알림이 맡는다. */
export function Waiting({ returnTo, onStop }: { returnTo: RefObject<HTMLButtonElement | null>; onStop: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  // 그만두든 실패하든 버튼이 사라지기 직전에, 초점이 여기 있으면 돌려준다.
  useLayoutEffect(() => {
    const [el, button] = [box.current, returnTo.current]
    return () => { if (el?.contains(document.activeElement)) button?.focus() }
  }, [returnTo])
  return (
    <div ref={box} className="waiting">
      <div className="riding" aria-hidden="true" />
      <button type="button" className="back" onClick={onStop}>그만두기</button>
    </div>
  )
}
