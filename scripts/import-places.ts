import { db } from '../src/server/db'
import { importPlaces } from '../src/server/import-places'
import { createTourApi } from '../src/server/tour-api'

async function main() {
  const key = process.env.TOUR_API_KEY
  if (!key) throw new Error('.env.local에 TOUR_API_KEY를 넣어 주세요')
  const { listed, details, remaining } = await importPlaces(createTourApi(key), { maxDetails: 600 })
  console.log(`장소 ${listed}곳, 상세 ${details}곳 받음, 남은 상세 ${remaining}곳`)
  if (remaining) console.log('다시 실행하면 이어서 받습니다')
}

main()
  .catch((error: Error) => {
    console.error(`멈췄습니다. ${error.message}`)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
