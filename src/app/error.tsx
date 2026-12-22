'use client'

export default function ErrorPage() {
  return (
    <main className="page">
      <p>지금은 화면을 불러올 수 없습니다. 잠시 뒤 다시 열어 주세요.</p>
      <button type="button" onClick={() => window.location.reload()}>다시 열기</button>
    </main>
  )
}
