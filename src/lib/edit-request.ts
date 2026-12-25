import { z } from 'zod'
import { MAX_STAY, MIN_STAY } from './course'
import type { CourseRequest } from './course-request'
import { parseCourseRequest } from './parse-course-request'

/** 브라우저가 보낸 이름이나 위치는 받지 않는다. 나머지는 DB에서 읽는다. */
export type KeptPlace = { placeId: string; stayMinutes: number }
type Parsed<T> = { ok: true; value: T } | { ok: false; message: string }

const INVALID = '코스를 확인하지 못했습니다. 코스를 다시 만들어 주세요.'
export const MAX_PLACES = 8

/** 장소는 숫자, 팝업은 uuid */
const placeId = z.union([z.string().regex(/^\d{1,20}$/), z.uuid()])
const places = z.array(z.object({ placeId, stayMinutes: z.number().int().min(MIN_STAY).max(MAX_STAY) })).max(MAX_PLACES)
const distinct = (ids: string[]) => new Set(ids).size === ids.length

function parseEdit<T>(schema: z.ZodType<T>, input: unknown, now: Date): Parsed<T & { request: CourseRequest }> {
  const edit = schema.safeParse(input)
  if (!edit.success) return { ok: false, message: INVALID }
  const request = parseCourseRequest((input as { request?: unknown }).request, now, { started: true })
  return request.ok ? { ok: true, value: { ...edit.data, request: request.value } } : request
}

const alternatives = z
  .object({ start: z.number().int(), places: places.min(1), index: z.number().int().min(0) })
  .refine(({ places, index }) => index < places.length && distinct(places.map(({ placeId }) => placeId)))

function parseFrom<T extends { start: number }>(schema: z.ZodType<T>, input: unknown, now: Date) {
  const parsed = parseEdit(schema, input, now)
  if (!parsed.ok) return parsed
  const { start, request } = parsed.value
  return start >= request.start && start < request.end ? parsed : { ok: false as const, message: INVALID }
}

export const parseAlternatives = (input: unknown, now: Date) => parseFrom(alternatives, input, now)

const save = z
  .object({ id: z.uuid().optional(), start: z.number().int(), places: places.min(1) })
  .refine(({ places }) => distinct(places.map(({ placeId }) => placeId)))

export const parseSave = (input: unknown, now: Date) => parseFrom(save, input, now)

const remake = z
  .object({ keep: places, avoid: z.array(placeId).min(1) })
  .refine(({ keep, avoid }) => keep.length + avoid.length <= MAX_PLACES && distinct([...keep.map(({ placeId }) => placeId), ...avoid]))

export const parseRemake = (input: unknown, now: Date) => parseEdit(remake, input, now)
