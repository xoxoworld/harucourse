import { useState, type ReactNode, type Ref } from 'react'
import { TASTE_NAMES } from '../lib/course-request'
import { clock, hoursLabel, isOpen, kakaoPlaceUrl, kakaoRouteUrl, reasonText, stayText, travelText, untilText } from '../lib/course-text'
import type { Photo } from '../server/candidates'
import type { ShownStop } from '../lib/real-course'
import { ReportPlace } from './report-place'
import { TasteDot } from './taste-dot'

type Props = { ref?: Ref<HTMLLIElement>; stop: ShownStop; previous?: ShownStop; number: number; last: boolean; selected: boolean; pinned?: boolean; onSelect: () => void; children?: ReactNode }

/** 접힌 동안에는 받지 않는다. 변경 금지(3유형)가 많아 자르거나 다시 압축하지 않고 원본을 그대로 보여 준다. */
function PlacePhoto({ title, photo }: { title: string; photo: Photo }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    <figure className="photo">
      {/* 화면이 준비되기 전에 실패했으면 onError가 오지 않으므로 ref에서도 본다. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- next/image는 사진을 다시 압축한다 */}
      <img
        ref={(el) => { if (el?.complete && !el.naturalWidth) setFailed(true) }}
        src={photo.url} alt={`${title} 사진`} loading="lazy" onError={() => setFailed(true)}
      />
      <figcaption>사진: 한국관광공사, 공공누리 {photo.license.replace('Type', '')}유형</figcaption>
    </figure>
  )
}

/** 목록의 작은 사진. 관광공사가 따로 주는 작은 것을 쓰고, 없으면 원본을 쓴다. 이름이 옆에 있어 화면 낭독기에는 읽히지 않는다. */
export function SmallPhoto({ stop: { photo, taste } }: { stop: Pick<ShownStop, 'photo' | 'taste'> }) {
  const [failed, setFailed] = useState(0)
  const src = photo && [...new Set([photo.url.replace('_image2_', '_image3_'), photo.url])][failed]
  if (!src) return <span className="small none"><TasteDot taste={taste} />사진 없음</span>
  return (
    // eslint-disable-next-line @next/next/no-img-element -- next/image는 사진을 다시 압축한다
    <img
      key={src} className="small" ref={(el) => { if (el?.complete && !el.naturalWidth) setFailed(failed + 1) }}
      src={src} alt="" loading="lazy" onError={() => setFailed(failed + 1)}
    />
  )
}

export const PhotoCredit = ({ stops }: { stops: Pick<ShownStop, 'photo'>[] }) => stops.some(({ photo }) => photo) && <p className="hint">사진: 한국관광공사</p>

export function StopItem({ ref, stop, previous, number, last, selected, pinned, onSelect, children }: Props) {
  const reason = reasonText(stop, { first: number === 1, last })
  return (
    <li ref={ref} className="stop" data-selected={selected}>
      {stop.travel && previous && (
        <a className="leg" href={kakaoRouteUrl(previous, stop, stop.travel.mode)} target="_blank" rel="noopener">
          {`${travelText(stop.travel)}${stop.late ? `, ${stop.late}분 늦음` : ''}, 길찾기`}
        </a>
      )}
      <button type="button" className="node" aria-pressed={selected} aria-label={`${number}번 ${stop.title}`} onClick={onSelect}>
        {number}
      </button>
      {/* 순서를 옮겨도 펼친 채로 남게 여닫음은 브라우저에 맡긴다. */}
      <details className="stop-body">
        <summary>
          <SmallPhoto key={stop.photo?.url} stop={stop} />
          <span className="time"><time>{clock(stop.start)}</time><span className="unseen">부터</span> <span>{stayText(stop.end - stop.start)}</span></span>
          <h2>{stop.title}</h2>
          <span className="facts">
            <span className="kind"><TasteDot taste={stop.taste} />{TASTE_NAMES[stop.taste]}</span>
            {stop.until && <span>{untilText(stop.until)}</span>}
            {!isOpen(stop) && <span className="unsure">{hoursLabel(stop)}</span>}
            {pinned && <span className="pinned">고정함</span>}
          </span>
        </summary>
        <div className="more">
          {stop.photo && <PlacePhoto key={stop.photo.url} title={stop.title} photo={stop.photo} />}
          {reason && <p>{reason}</p>}
          {stop.hoursText && <p className="source">영업시간: {stop.hoursText}</p>}
          {stop.restText && <p className="source">휴무일: {stop.restText}</p>}
          <p className="address">
            {stop.address} <a href={kakaoPlaceUrl(stop)} target="_blank" rel="noopener" aria-label={`${stop.title} 카카오맵에서 보기, 새 창`}>카카오맵에서 보기</a>
          </p>
          {children}
          {stop.taste !== 'popup' && <ReportPlace placeId={stop.placeId} title={stop.title} />}
        </div>
      </details>
    </li>
  )
}
