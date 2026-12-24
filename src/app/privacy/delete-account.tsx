'use client'

import { useId, useState } from 'react'
import { authClient } from '../../lib/auth-client'

export function DeleteAccount() {
  // 묻다가 그만두면(false) 다시 나온 버튼으로 초점이 돌아온다.
  const [asking, setAsking] = useState<boolean | null>(null)
  const warning = useId()
  const [said, setSaid] = useState('')

  async function remove() {
    const { error } = await authClient.deleteUser()
    if (error) setSaid('탈퇴하지 못했습니다. 잠시 뒤 다시 눌러 주세요.')
    // 로그인한 채로 받아 둔 화면이 남지 않게 새로 연다.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    else window.location.assign('/')
  }

  return (
    <div className="danger">
      {asking ? (
        <>
          <p id={warning}>저장한 코스와 공유 링크, 등록한 팝업도 모두 없어지고 되돌릴 수 없습니다.</p>
          <button type="button" className="destroy" aria-describedby={warning} onClick={remove}>모두 지우고 탈퇴</button>
          <button type="button" autoFocus onClick={() => setAsking(false)}>그만두기</button>
        </>
      ) : (
        <button type="button" autoFocus={asking === false} onClick={() => setAsking(true)}>탈퇴</button>
      )}
      <p role="status">{said}</p>
    </div>
  )
}
