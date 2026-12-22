import { GoogleGenAI } from '@google/genai'
import { z } from 'zod'

export type Suggestion = { number: number; stayMinutes: number; reason: string }
export type AskAi = (prompt: { system: string; input: string }) => Promise<Suggestion[]>

const TIMEOUT_MS = 25_000

const answerSchema = z.object({
  picks: z
    .array(
      z.object({
        number: z.number().int().describe('후보 번호'),
        stayMinutes: z.number().int().describe('머무는 시간(분), 15~180'),
        reason: z.string().describe('고른 이유, 한국어 한 문장'),
      }),
    )
    .min(1)
    .max(8)
    .describe('방문 순서대로 3~6곳'),
})

export function createGemini(apiKey: string, model: string): AskAi {
  const ai = new GoogleGenAI({ apiKey })

  return async ({ system, input }) => {
    let text: string | undefined
    try {
      const interaction = await ai.interactions.create(
        {
          model,
          system_instruction: system,
          input,
          store: false,
          generation_config: { thinking_level: 'low' },
          response_format: { type: 'text', mime_type: 'application/json', schema: z.toJSONSchema(answerSchema) },
        },
        // 자동 재시도는 무료 한도를 두 번 쓰므로 끈다.
        { timeout: TIMEOUT_MS, maxRetries: 0 },
      )
      text = interaction.output_text
    } catch (error) {
      // 원래 오류에는 요청 정보가 들어 있을 수 있어 넘기지 않는다.
      const message = error instanceof Error ? error.message : String(error)
      throw new Error(`Gemini 호출 실패: ${message.replaceAll(apiKey, '[키]').slice(0, 300)}`)
    }
    return answerSchema.parse(JSON.parse(text ?? '')).picks
  }
}
