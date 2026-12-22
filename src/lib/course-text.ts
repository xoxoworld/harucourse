/** 0시부터 지난 분을 "14:30"으로. 자정을 넘으면 "다음날 01:00". */
export function clock(minutes: number) {
  const text = `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  if (minutes === 24 * 60) return '24:00'
  return minutes > 24 * 60 ? `다음날 ${text}` : text
}
