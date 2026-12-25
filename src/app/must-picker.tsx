'use client'

import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { MAX_MUST, TASTE_NAMES, type CourseRequest } from '../lib/course-request'
import { searchPlaces, type PlaceName } from '../lib/must'

const SHOWN = 8

/** 동네의 이름 목록을 한 번 받아 브라우저에서 찾는다. 동네가 바뀌면 key로 새로 그린다. */
export function MustPicker({ areaId, ids, onChange }: { areaId: CourseRequest['areaId']; ids: string[]; onChange: (ids: string[]) => void }) {
  const [places, setPlaces] = useState<PlaceName[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [text, setText] = useState('')
  const [said, setSaid] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const full = useRef<HTMLParagraphElement>(null)
  const loading = useRef(false)
  const chosenId = useId()

  async function load() {
    if (loading.current) return
    loading.current = true
    setFailed(false)
    try {
      const response = await fetch(`/api/places/${areaId}`)
      if (!response.ok) throw new Error(String(response.status))
      setPlaces(await response.json())
    } catch {
      setFailed(true)
      // 받았으면 풀지 않는다. 다시 그려지기 전에 글자를 치면 또 받는다.
      loading.current = false
    }
  }

  // 로그인하고 돌아왔으면 번호만 남아 있어 이름을 받아야 한다. 화면이 준비되기 전에 쓴 글자도 읽어 온다.
  const start = useEffectEvent(() => {
    const typed = input.current?.value ?? ''
    if (typed) setText(typed)
    if (typed || ids.length) load()
  })
  useEffect(() => start(), [])

  function change(next: string[], done: string) {
    flushSync(() => {
      onChange(next)
      setSaid(done)
      setText('')
    })
    if (input.current) input.current.value = ''
    // 누른 버튼이 사라지므로 초점을 옮긴다.
    ;(input.current ?? full.current)?.focus()
  }

  const matched = places && searchPlaces(places, text)
  const found = matched?.filter(({ id }) => !ids.includes(id))
  const count = !found ? '' : !found.length && matched?.length ? '이미 넣었습니다.' : !found.length ? '이 동네 자료에 없습니다. 한국관광공사 자료에 있는 곳만 넣을 수 있습니다.'
    : found.length > SHOWN ? `${SHOWN}곳을 보여 드립니다. 더 있습니다. 이름을 더 써 주세요.` : `${found.length}곳을 찾았습니다.`
  const waiting = !places && !failed && text.trim() ? '장소 목록을 받고 있습니다.' : ''

  return (
    <fieldset className="must">
      <legend>꼭 갈 곳</legend>
      <p id="must-hint" className="hint">안 써도 됩니다. {MAX_MUST}곳까지 넣으면 모두 들어간 코스를 짭니다.</p>
      {/* 찾은 곳이 길어도 밀리지 않고, 찾기 칸 다음에 바로 '넣기'로 가게 위에 둔다. */}
      {ids.length > 0 && (
        <div>
          <h2 id={chosenId}>{`넣은 곳 ${ids.length}/${MAX_MUST}`}</h2>
          <ol aria-labelledby={chosenId}>
            {ids.map((id, i) => {
              const place = places?.find((each) => each.id === id)
              const title = place?.title ?? `꼭 갈 곳 ${i + 1}번`
              return (
                <li key={id}>
                  <p><strong>{`${i + 1}. ${title}`}</strong> {place && <span id={`must-${id}`}>{TASTE_NAMES[place.taste]}, {place.address}</span>}</p>
                  <button type="button" aria-label={`${title} 빼기`} aria-describedby={`must-${id}`} onClick={() => change(ids.filter((each) => each !== id), `뺌: ${title}`)}>빼기</button>
                </li>
              )
            })}
          </ol>
        </div>
      )}
      {ids.length < MAX_MUST ? (
        <label className="field">
          장소 이름
          {/* Enter가 코스 만들기를 누르지 않게 한다. */}
          <input
            ref={input} type="search" autoComplete="off" placeholder="두 글자부터 찾습니다" aria-describedby="must-hint"
            onFocus={load} onChange={(event) => { setText(event.target.value); setSaid(''); if (!failed) load() }}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }}
          />
        </label>
      ) : <p ref={full} tabIndex={-1}>{MAX_MUST}곳까지 넣을 수 있습니다. 바꾸려면 하나를 빼 주세요.</p>}
      <p className="hint" role="status">{failed ? '장소 목록을 받지 못했습니다. 연결을 확인하고 다시 받아 주세요.' : said || waiting || count}</p>
      {failed && <button type="button" onClick={() => { (input.current ?? full.current)?.focus(); load() }}>다시 받기</button>}
      {!!found?.length && (
        <ul aria-label="찾은 곳">
          {found.slice(0, SHOWN).map(({ id, title, taste, address }) => (
            <li key={id}>
              <p><strong>{title}</strong> <span id={`must-${id}`}>{TASTE_NAMES[taste]}, {address}</span></p>
              <button type="button" aria-label={`${title} 넣기`} aria-describedby={`must-${id}`} onClick={() => change([...ids, id], `넣음: ${title}`)}>넣기</button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  )
}
