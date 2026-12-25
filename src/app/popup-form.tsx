'use client'

import { useRouter } from 'next/navigation'
import { useId, useRef, useState, type SubmitEvent } from 'react'
import { TIME_STEP } from '../lib/course-request'
import { clock } from '../lib/course-text'
import { MAX_TITLE, NO_PLACE, type PopupInput } from '../lib/popup-request'
import type { Point } from '../lib/travel'
import { LocationPicker } from './location-picker'
import { useReady } from './use-ready'

const TIMES = Array.from({ length: (24 * 60) / TIME_STEP + 1 }, (_, i) => i * TIME_STEP)

/** popup이 있으면 고치고, 없으면 새로 등록한다. */
export function PopupForm({ popup, today }: { popup?: PopupInput & { id: string }; today: string }) {
  const router = useRouter()
  const ready = useReady()
  const [point, setPoint] = useState<Point | null>(popup ? { lat: popup.lat, lng: popup.lng } : null)
  const [error, setError] = useState('')
  // 묻다가 그만두면(false) 다시 나온 버튼으로 초점이 돌아온다.
  const [asking, setAsking] = useState<boolean | null>(null)
  const warning = useId()
  // 화면이 다시 그려지기 전에 또 눌러도 한 번만 보낸다.
  const busy = useRef(false)

  async function send(method: 'POST' | 'PUT' | 'DELETE', body?: object) {
    if (busy.current) return false
    busy.current = true
    setError('')
    try {
      const response = await fetch(`/api/popups${popup ? `/${popup.id}` : ''}`, { method, body: body && JSON.stringify(body) })
      if (!response.ok) {
        setError((await response.json()).message)
        return false
      }
      router.push('/popups')
      router.refresh()
      return true
    } catch {
      setError('연결을 확인하고 다시 눌러 주세요.')
      return false
    } finally {
      busy.current = false
    }
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    if (!point) {
      setError(NO_PLACE)
      form.querySelector<HTMLElement>('.where')!.focus()
      return
    }
    const data = new FormData(form)
    const time = (name: string) => (data.get(name) ? Number(data.get(name)) : null)
    const done = await send(popup ? 'PUT' : 'POST', {
      ...point, title: data.get('title'), firstDay: data.get('firstDay'), lastDay: data.get('lastDay'),
      opens: time('opens'), closes: time('closes'), url: data.get('url'),
    })
    // 떠난 화면도 그대로 살아 있어, 비우지 않으면 다음 등록 때 다시 나온다.
    if (done && !popup) {
      form.reset()
      setPoint(null)
    }
  }

  const times = (name: 'opens' | 'closes') => (
    <select name={name} defaultValue={popup?.[name] ?? ''}>
      <option value="">모름</option>
      {TIMES.map((time) => <option key={time} value={time}>{clock(time)}</option>)}
    </select>
  )

  return (
    <form className="form" onSubmit={submit}>
      <label className="field">
        이름
        <input type="text" name="title" maxLength={MAX_TITLE} defaultValue={popup?.title} required aria-describedby="title-hint" autoComplete="off" />
      </label>
      <p id="title-hint" className="hint">개인정보를 쓰지 마세요. 코스를 짤 때 구글 AI로 보냅니다.</p>
      <div className="days">
        <label className="field">시작하는 날<input type="date" name="firstDay" defaultValue={popup?.firstDay ?? today} required /></label>
        <label className="field">끝나는 날<input type="date" name="lastDay" defaultValue={popup?.lastDay} required /></label>
        <label className="field">여는 시각{times('opens')}</label>
        <label className="field">닫는 시각{times('closes')}</label>
      </div>
      <LocationPicker value={point} onChange={setPoint} />
      <label className="field">
        링크
        <input type="text" inputMode="url" name="url" defaultValue={popup?.url ?? ''} placeholder="https://" aria-describedby="url-hint" autoComplete="off" />
      </label>
      <p id="url-hint" className="hint">안 써도 됩니다. “내 팝업”에서만 보이고 공유한 코스에는 나오지 않습니다.</p>
      <p role="alert" className="error">{error}</p>
      <button type="submit" className="make" disabled={!ready}>{popup ? '저장' : '등록'}</button>
      {popup && (asking ? (
        <div className="danger">
          <p id={warning}>삭제하면 되돌릴 수 없습니다.</p>
          <button type="button" className="destroy" aria-describedby={warning} onClick={() => send('DELETE')}>팝업 삭제</button>
          <button type="button" autoFocus onClick={() => setAsking(false)}>그만두기</button>
        </div>
      ) : (
        <p className="danger"><button type="button" autoFocus={asking === false} onClick={() => setAsking(true)}>삭제</button></p>
      ))}
    </form>
  )
}
