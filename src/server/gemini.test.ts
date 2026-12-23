import { afterEach, expect, test, vi } from 'vitest'
import { BusyError, createGemini, SlowError } from './gemini'

const KEY = 'test-secret-key'
afterEach(() => vi.unstubAllGlobals())

function reply(text: string, status = 200) {
  const fetcher = vi.fn<(...args: Parameters<typeof fetch>) => Promise<Response>>(async () => new Response(
    status === 200
      ? JSON.stringify({ id: '1', object: 'interaction', status: 'completed', model: 'm', steps: [{ type: 'model_output', content: [{ type: 'text', text }] }] })
      : JSON.stringify({ error: { code: status, message: text } }),
    { status, headers: { 'content-type': 'application/json' } }))
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}
const ask = () => createGemini(KEY, 'gemini-test')({ system: '규칙', input: '{}' })

test('저장하지 않도록 요청하고, 정해진 형식의 답을 돌려준다', async () => {
  const picks = [{ number: 1, stayMinutes: 60, reason: '이유' }]
  const fetcher = reply(JSON.stringify({ picks }))
  expect(await ask()).toEqual(picks)
  const [input, init] = fetcher.mock.calls[0]
  const body = JSON.parse(await new Request(input, init).text())
  expect(body).toMatchObject({ model: 'gemini-test', store: false, system_instruction: '규칙', input: '{}', response_format: { mime_type: 'application/json' } })
})

test.each(['글입니다', '{}', '{"picks":[]}', '{"picks":[{"number":"1"}]}'])('형식이 다른 답은 오류다: %s', async (text) => {
  reply(text)
  await expect(ask()).rejects.toThrow()
})

test('한도 초과는 다시 시도하지 않고, 오류에 키가 없다', async () => {
  const fetcher = reply(`quota ${KEY}`, 429)
  const error: Error = await ask().then(() => { throw new Error('성공하면 안 된다') }, (e) => e)
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(`${error.message} ${error.stack} ${JSON.stringify(error)} ${String(error.cause)}`).not.toContain(KEY)
})

test('답이 잘려도 이어받기로 한도를 더 쓰지 않는다', async () => {
  const fetcher = vi.fn(async () => Response.json({ id: '1', object: 'interaction', status: 'requires_continuation', continuation_token: 't', model: 'm', steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"picks":[' }] }] }))
  vi.stubGlobal('fetch', fetcher)
  await expect(ask()).rejects.toThrow()
  expect(fetcher).toHaveBeenCalledTimes(1)
})

test('형식이 다른 답의 내용은 오류에 남기지 않는다', async () => {
  reply('제 전화번호는 010 입니다')
  await expect(ask()).rejects.toThrow(/^Gemini 답의 형식이 다릅니다$/)
})

test.each([[429, true], [503, true], [400, false], [500, false]])('%i 오류는 바쁜 것인가: %s', async (status, busy) => {
  reply('오류', status)
  expect((await ask().catch((error) => error)) instanceof BusyError).toBe(busy)
})

test('세 곳 이상 고르라고 스키마로 요구한다', async () => {
  const fetcher = reply('{"picks":[{"number":1,"stayMinutes":60,"reason":""}]}')
  await ask()
  const body = JSON.parse(await new Request(...fetcher.mock.calls[0]).text())
  expect(body.response_format.schema.properties.picks.minItems).toBe(3)
})

// 진짜 fetch처럼 요청을 붙잡아 둔다. 놓으면 메모리를 정리할 때 시간 제한 신호까지 사라져 가끔 멈춘다.
const held: unknown[] = []

test('정한 시간 안에 답이 없으면 늦은 것으로 알린다', async () => {
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => new Promise((_, reject) => {
    held.push(input, init)
    const signal = init?.signal ?? (input as Request).signal
    signal.addEventListener('abort', () => reject(signal.reason))
  }))
  const error = await createGemini(KEY, 'gemini-test', 50)({ system: '', input: '{}' }).catch((e) => e)
  expect(error).toBeInstanceOf(SlowError)
})

test('답을 보내다 멈춰도 늦은 것으로 알린다', async () => {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    held.push(input, init)
    const signal = init?.signal ?? (input as Request).signal
    const body = new ReadableStream({ start: (stream) => signal.addEventListener('abort', () => stream.error(signal.reason)) })
    return new Response(body, { headers: { 'content-type': 'application/json' } })
  })
  expect(await createGemini(KEY, 'gemini-test', 50)({ system: '', input: '{}' }).catch((e) => e)).toBeInstanceOf(SlowError)
})
