import { createGemini, type AskAi } from '../src/server/gemini'
import type { Ask } from './score'

/** 같은 모델은 돌려받은 하나를 함께 써야 부르는 간격이 지켜진다. */
export function model(name: string, intervalMs: number, timeout?: number) {
  const gemini = createGemini(process.env.GEMINI_API_KEY!, name, timeout)
  let next = 0
  let interval = intervalMs
  return (asks: Ask[]): AskAi => async (prompt) => {
    const at = Math.max(Date.now(), next)
    next = at + interval
    await new Promise((resolve) => setTimeout(resolve, at - Date.now()))
    const ask: Ask = { model: name, input: prompt.input, seconds: 0 }
    asks.push(ask)
    const started = Date.now()
    try {
      return (ask.picks = await gemini(prompt))
    } catch (error) {
      ask.error = error instanceof Error ? error.message : String(error)
      if (/per day/.test(ask.error)) next = interval = 0 // 하루 한도가 차면 바로 거절되므로 간격이 필요 없다
      throw error
    } finally {
      ask.seconds = (Date.now() - started) / 1000
    }
  }
}
