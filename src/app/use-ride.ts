import { useEffect, useEffectEvent, useRef, type RefObject } from 'react'

const centerOf = (node: Element) => {
  const { top, height } = node.getBoundingClientRect()
  return top + height / 2
}

/** 고르는 기준선. 스크롤할수록 지도 바로 아래에서 화면 끝까지 내려간다. 그래야 마지막 장소까지 빠짐없이 지난다. */
function lineOf(ol: HTMLOListElement) {
  const top = parseFloat(getComputedStyle(ol.children[0]).scrollMarginTop)
  const end = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
  const speed = (window.innerHeight - top) / end
  return { y: top + speed * window.scrollY, speed }
}

/** 기준선을 지난 마지막 장소. 아직 없으면 null. */
function placeAt(ol: HTMLOListElement) {
  const { y } = lineOf(ol)
  const passed = [...ol.querySelectorAll('.node')].filter((node) => centerOf(node) <= y).length
  return passed ? passed - 1 : null
}

/** 스크롤한 만큼 노선을 따라가며 지금 장소를 고른다. 맨 위에서는 아무 곳도 고르지 않는다(null). */
export function useRide(list: RefObject<HTMLOListElement | null>, selected: number | null, onPick: (index: number | null) => void) {
  // 직접 고른 곳까지 화면이 움직이는 동안에는 지나치는 장소를 고르지 않는다. null이면 붙잡지 않는다.
  const held = useRef<number | null>(null)
  const pick = useEffectEvent((index: number | null) => { if (index !== selected) onPick(index) })

  useEffect(() => {
    const ol = list.current
    if (!ol) return
    let frame = 0
    const draw = (scrolled: boolean) => {
      if (scrolled && held.current === null) pick(placeAt(ol))
      const nodes = [...ol.querySelectorAll('.node')].map(centerOf)
      const line = lineOf(ol).y
      const [first, last] = [nodes[0], nodes[nodes.length - 1]]
      ol.style.setProperty('--from', `${first - ol.getBoundingClientRect().top}px`)
      ol.style.setProperty('--ride', `${Math.min(Math.max(line, first), last) - first}px`)
    }
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => draw(true))
    }
    const release = () => { held.current = null }
    // 앞서 하던 스크롤의 scrollend가 늦게 오거나, 움직이는 사이 목록이 밀려 고른 곳에 닿지 못하기도 한다. 그때는 직접 스크롤할 때까지 놓지 않는다.
    const onScrollEnd = () => { if (placeAt(ol) === held.current) release() }
    // 장소를 펼치면 길이만 다시 맞추고, 고른 곳은 그대로 둔다.
    const resized = new ResizeObserver(() => draw(false))
    resized.observe(ol)
    window.addEventListener('scroll', onScroll, { passive: true })
    const inputs = ['wheel', 'touchmove', 'keydown']
    inputs.forEach((type) => window.addEventListener(type, release, { passive: true }))
    window.addEventListener('scrollend', onScrollEnd)
    return () => {
      cancelAnimationFrame(frame)
      resized.disconnect()
      window.removeEventListener('scroll', onScroll)
      inputs.forEach((type) => window.removeEventListener(type, release))
      window.removeEventListener('scrollend', onScrollEnd)
    }
  }, [list])

  /** 직접 고른 장소를 기준선까지 민다. 그래야 이어서 스크롤해도 앞 장소로 돌아가지 않는다. 동작 줄이기를 켰으면 바로 옮긴다. */
  return (index: number) => {
    const ol = list.current!
    const { y, speed } = lineOf(ol)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    onPick(index)
    // 화면이 1px 내려가면 장소는 1px 올라오고 기준선은 speed만큼 내려온다. 조금 더 밀어 확실히 지나게 한다.
    const top = Math.ceil((centerOf(ol.querySelectorAll('.node')[index]) - y) / (1 + speed)) + 2
    // 움직이지 않으면 scrollend도 오지 않으므로 붙잡지 않는다.
    held.current = top ? index : null
    window.scrollBy({ top, behavior: still ? 'auto' : 'smooth' })
  }
}
