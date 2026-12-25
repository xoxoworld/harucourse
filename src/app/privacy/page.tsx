import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { Suspense } from 'react'
import { getUser } from '../../server/auth'
import { DeleteAccount } from './delete-account'

export const metadata: Metadata = { title: '개인정보 안내 | 하루코스' }

async function Leave() {
  const requestHeaders = await headers()
  // DB가 멈춰도 안내는 읽을 수 있어야 한다.
  const user = await getUser(requestHeaders).catch((error) => {
    console.error('로그인 확인 실패:', error)
    return 'unknown' as const
  })
  if (user === 'unknown') return <p>지금은 로그인을 확인할 수 없어 탈퇴 버튼을 보여 주지 못합니다. 잠시 뒤 다시 열어 주세요.</p>
  return user ? <DeleteAccount /> : <p>로그인하면 이 자리에 탈퇴 버튼이 나옵니다.</p>
}

export default function Privacy() {
  return (
    <main className="page">
      <h1 className="sign">개인정보 안내</h1>
      <p>로그인하지 않아도 코스를 만들고 고칠 수 있습니다. 로그인은 코스를 저장하고 공유할 때만 필요합니다.</p>
      <h2>저장하는 것</h2>
      <ul>
        <li>구글 계정의 이름과 이메일, 계정 번호. 누구의 코스인지 구분하는 데만 씁니다.</li>
        <li>저장한 코스의 동네, 날짜, 시간, 장소.</li>
        <li>등록한 팝업의 이름, 위치, 기간, 영업시간, 링크.</li>
        <li>하루 사용 횟수. IP 주소는 알아볼 수 없게 바꾼 값으로만 셉니다.</li>
      </ul>
      <h2>저장하지 않는 것</h2>
      <p>구글 프로필 사진과 접근 권한, IP 주소 원문, 한 줄 요청에 쓴 글은 저장하지 않습니다.</p>
      <h2>밖으로 보내는 것</h2>
      <p>팝업 이름과 한 줄 요청에 쓴 글은 코스를 짜도록 구글의 AI로 보내고, 구글이 제품을 고치는 데 쓸 수 있습니다. 개인정보를 쓰지 마세요. 지도는 카카오맵에서 바로 받아 오므로 카카오에 IP 주소가 전달됩니다. 이동 시간과 길을 찾으려고 코스에 든 장소의 좌표를 카카오로 보냅니다. 팝업의 위치도 들어갑니다. 누구의 코스인지와 내 위치는 보내지 않습니다. 장소 사진은 일정을 펼칠 때 한국관광공사 서버에서 바로 받아 오므로 그쪽에 IP 주소가 전달됩니다.</p>
      <h2>공유</h2>
      <p>공유 링크를 켠 코스는 주소를 아는 누구나 볼 수 있습니다. 내 이름과 이메일은 보이지 않고, 언제든 끌 수 있습니다. 코스에 넣은 팝업은 이름, 위치, 기간, 영업시간이 보이고 링크는 보이지 않습니다.</p>
      <h2>탈퇴</h2>
      <p>탈퇴하면 이름, 이메일, 저장한 코스, 등록한 팝업도 바로 지워집니다.</p>
      <Suspense fallback={<p>불러오는 중입니다.</p>}><Leave /></Suspense>
      <p><Link href="/">코스 만들기</Link></p>
    </main>
  )
}
