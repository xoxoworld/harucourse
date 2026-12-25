type Pixel = { x: number; y: number }

/** 앞 번호부터 보며, 이미 놓인 핀과 size보다 가까우면 그 핀에 묶는다. 핀은 묶음의 첫 장소에 선다. */
export function groupPins(points: Pixel[], size: number): number[][] {
  const groups: number[][] = []
  points.forEach(({ x, y }, i) => {
    const near = groups.find(([first]) => Math.hypot(points[first].x - x, points[first].y - y) < size)
    if (near) near.push(i)
    else groups.push([i])
  })
  return groups
}

/** 많이 묶이면 핀이 길어져 이웃을 가리므로 줄여 쓴다. */
export function pinText(group: number[]): string {
  return group.length > 3 ? `${group[0] + 1} 외 ${group.length - 1}` : group.map((i) => i + 1).join('·')
}

/** 읽어 주는 이름. 보이는 글이 그대로 들어가야 말로도 고를 수 있다. */
export const pinName = (group: number[], titles: string[]) => `${pinText(group)}${group.length > 3 ? '곳' : '번'} ${group.map((i) => titles[i]).join(', ')}`
