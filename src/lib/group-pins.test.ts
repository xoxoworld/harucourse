import { expect, test } from 'vitest'
import { groupPins, pinName, pinText } from './group-pins'

test('가까운 핀만 묶고 순서를 지킨다', () => {
  expect(groupPins([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 39 }, { x: 40, y: 0 }, { x: 100, y: 10 }], 40)).toEqual([[0, 2], [1, 4], [3]])
  expect(groupPins([], 40)).toEqual([])
})

test('묶인 번호를 보여 주고 넷부터는 줄인다', () => {
  expect([[4], [1, 4], [0, 1, 4], [0, 1, 2, 3]].map(pinText)).toEqual(['5', '2·5', '1·2·5', '1 외 3'])
})

test('이름에 보이는 글이 그대로 들어간다', () => {
  const titles = ['가', '나', '다', '라', '마']
  expect([[4], [0, 2], [0, 1, 2, 3]].map((group) => pinName(group, titles))).toEqual(['5번 마', '1·3번 가, 다', '1 외 3곳 가, 나, 다, 라'])
})
