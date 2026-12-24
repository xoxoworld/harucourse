import { useSyncExternalStore } from 'react'

const never = () => () => {}

/** 화면이 준비되기 전에 폼을 보내면 페이지가 새로 열려 쓴 것이 사라진다. 준비될 때까지 보내기 버튼을 꺼 둔다. */
export const useReady = () => useSyncExternalStore(never, () => true, () => false)
