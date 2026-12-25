import { HashLink } from './main-menu'

/** 소개에 쓰는 지어낸 예시. 시각이 없으면 지나치는 곳이다. */
const EXAMPLE = [
  { name: '작은 미술관', time: '12:00', note: '이 시각 영업' },
  { name: '소품 가게', note: '토요일 쉼' },
  { name: '골목 식당', time: '13:30', note: '이 시각 영업' },
  { name: '조용한 카페', time: '15:00', note: '이 시각 영업' },
  { name: '늦은 술집', note: '18:00부터 영업' },
  { name: '동네 편집숍', time: '16:30', note: '이 시각 영업' },
]

/** 만들기 화면 아래의 소개. 움직임은 CSS가 스크롤에 맞춘다. 지원하지 않으면 완성된 그림으로 보인다. */
export function Story() {
  return (
    <section className="story" aria-labelledby="story-title">
      <div className="stage">
        <h2 id="story-title" className="sign">하루는 이렇게 이어집니다</h2>
        <div className="demo" aria-hidden="true">
          <p className="demo-area"><span>청량리</span><span>성수</span><span>건대</span></p>
          <div className="demo-line">
            {EXAMPLE.map(({ name, time, note }) => (
              <p key={name} className={time ? 'demo-stop' : 'demo-stop demo-skip'}><b>{name}</b> <span>{note}</span> <time>{time}</time></p>
            ))}
          </div>
        </div>
        <ol className="story-steps">
          <li><strong>동네를 고릅니다.</strong> 역 하나가 하루의 시작입니다.</li>
          <li><strong>닫는 곳은 뺍니다.</strong> 쉬는 날과 영업시간을 보고, 모르면 모른다고 적습니다.</li>
          <li><strong>갈 수 있는 순서로 잇습니다.</strong> 머무는 시간과 이동 시간까지 맞춥니다.</li>
        </ol>
        <HashLink className="make" href="#make">코스 만들기</HashLink>
      </div>
    </section>
  )
}
