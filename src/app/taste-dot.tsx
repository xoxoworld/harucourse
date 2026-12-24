import { TASTE_NAMES, type Taste } from '../lib/course-request'

/** 호선 표시처럼 종류를 색과 첫 글자로 나눈다. 이름은 늘 옆에 따로 적는다. */
export const TasteDot = ({ taste }: { taste: Taste }) => <span className="dot" data-taste={taste} aria-hidden="true">{TASTE_NAMES[taste][0]}</span>
