import { straightKm, type Point } from './travel'

const NOT_FOR_A_DAY_OUT = /약국|의원|병원|치과|안과|안경|옵티컬|오렌즈|윙크렌즈|렌즈(?:미|베리|타운)|^(?:CU|GS25|세븐일레븐|이마트24|미니스톱)(?:\s|$)/

/** 쇼핑 분류에 섞인 약국, 의원, 편의점, 안경점을 거른다. */
export function isCoursePlace(typeId: number, title: string) {
  return typeId !== 38 || !NOT_FOR_A_DAY_OUT.test(title)
}

function nameKey(title: string) {
  return title.replace(/\[[^\]]*\]|\([^)]*\)|\s/g, '').toLowerCase() || title
}

/** 100m 안에 이름이 같은 곳은 먼저 나온 하나만 남긴다. */
export function dedupe<T extends Point & { title: string }>(places: T[]): T[] {
  const kept = new Map<string, T[]>()
  return places.filter((place) => {
    const key = nameKey(place.title)
    const same = kept.get(key) ?? []
    if (same.some((other) => straightKm(other, place) <= 0.1)) return false
    kept.set(key, [...same, place])
    return true
  })
}
