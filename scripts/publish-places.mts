/** 로컬 DB의 장소를 운영 DB로 옮긴다. 운영 DB의 장소 표만 통째로 바꾸고, 사용량은 건드리지 않는다. */
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'

const source = parseEnv(readFileSync('.env', 'utf8')).DATABASE_URL
const target = process.env.DATABASE_URL
if (!source || !target || source === target) throw new Error('.env에는 로컬 DB, .env.neon에는 운영 DB 주소가 있어야 합니다')

const connect = (connectionString: string) => new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
const local = connect(source)
const live = connect(target)

const places = await local.place.findMany()
if (!places.length) throw new Error('로컬 DB에 장소가 없습니다. npm run places:import를 먼저 실행하세요')
await live.$transaction([live.place.deleteMany(), live.place.createMany({ data: places })])
console.log(`장소 ${await live.place.count()}곳을 옮겼습니다`)
await Promise.all([local.$disconnect(), live.$disconnect()])
