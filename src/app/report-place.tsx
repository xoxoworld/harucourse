import { useRef, useState } from 'react'
import { REPORT_KINDS, type ReportKind } from '../lib/report'

export function ReportPlace({ placeId, title }: { placeId: string; title: string }) {
  const [open, setOpen] = useState(false)
  const [said, setSaid] = useState('')
  const toggle = useRef<HTMLButtonElement>(null)
  const kinds = useRef<HTMLDivElement>(null)
  const [sending, setSending] = useState(false)

  async function send(kind: ReportKind) {
    if (sending) return
    setSending(true)
    setSaid('보내고 있습니다.')
    try {
      const response = await fetch('/api/reports', { method: 'POST', body: JSON.stringify({ placeId, kind }) })
      if (!response.ok) return setSaid((await response.json()).message)
      setSaid('알려 주셔서 고맙습니다. 장소 정보를 확인할 때 쓰겠습니다.')
      // 누른 버튼이 사라지므로 초점을 먼저 옮긴다. 기다리는 동안 다른 곳으로 갔으면 그대로 둔다.
      if (kinds.current?.contains(document.activeElement)) toggle.current?.focus()
      setOpen(false)
    } catch {
      setSaid('연결을 확인하고 다시 눌러 주세요.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="report">
      <button ref={toggle} type="button" className="report-open" aria-expanded={open} aria-disabled={sending} aria-label={`${title} 정보가 달라요`} onClick={() => { if (sending) return; setOpen(!open); setSaid('') }}>정보가 달라요</button>
      {open && (
        <div ref={kinds} role="group" aria-label={`${title}, 무엇이 다른가요?`} className="edit">
          {Object.entries(REPORT_KINDS).map(([kind, label]) => <button key={kind} type="button" aria-disabled={sending} onClick={() => send(kind as ReportKind)}>{label}</button>)}
        </div>
      )}
      <p className="hint" role="status">{said}</p>
    </div>
  )
}
