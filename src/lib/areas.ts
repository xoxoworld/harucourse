import { straightKm, type Point } from './travel'

/** 화면에 나오는 순서 */
export const REGIONS = ['도심', '서북', '동북', '동부', '강남', '서남'] as const

type AreaInfo = Point & { id: string; name: string; station: string; region: (typeof REGIONS)[number]; radiusKm: number }

/**
 * 좌표는 역의 것이고, 역에서 radiusKm 안의 곳만 코스에 넣는다. 권역마다 처음 적힌 동네가 먼저 골라져 있다.
 * 반경을 정한 기준은 docs/superpowers/specs/2026-12-24-all-seoul-design.md에 있다.
 */
export const AREAS = [
  { id: 'seongsu', name: '성수', station: '성수역', region: '동부', radiusKm: 1, lat: 37.5446, lng: 127.0557 },
  { id: 'konkuk', name: '건대', station: '건대입구역', region: '동부', radiusKm: 1.5, lat: 37.5404, lng: 127.0701 },
  { id: 'cheongnyangni', name: '청량리', station: '청량리역', region: '동부', radiusKm: 1.5, lat: 37.5803, lng: 127.0464 },
  { id: 'sangbong', name: '상봉', station: '상봉역', region: '동부', radiusKm: 3, lat: 37.5966, lng: 127.0856 },
  { id: 'hongdae', name: '홍대', station: '홍대입구역', region: '서북', radiusKm: 1, lat: 37.5568, lng: 126.9237 },
  { id: 'hapjeong', name: '합정', station: '합정역', region: '서북', radiusKm: 1, lat: 37.5494, lng: 126.9137 },
  { id: 'sinchon', name: '신촌', station: '신촌역', region: '서북', radiusKm: 1, lat: 37.5552, lng: 126.9369 },
  { id: 'bulgwang', name: '불광', station: '불광역', region: '서북', radiusKm: 3, lat: 37.6109, lng: 126.9296 },
  { id: 'seongbuk', name: '성북', station: '한성대입구역', region: '동북', radiusKm: 1, lat: 37.5885, lng: 127.0061 },
  { id: 'suyu', name: '수유', station: '수유역', region: '동북', radiusKm: 2.5, lat: 37.638, lng: 127.0257 },
  { id: 'ssangmun', name: '쌍문', station: '쌍문역', region: '동북', radiusKm: 2.5, lat: 37.6484, lng: 127.0346 },
  { id: 'taereung', name: '태릉', station: '태릉입구역', region: '동북', radiusKm: 3, lat: 37.6177, lng: 127.0757 },
  { id: 'jongno', name: '종로', station: '종로3가역', region: '도심', radiusKm: 1, lat: 37.5716, lng: 126.9919 },
  { id: 'anguk', name: '안국', station: '안국역', region: '도심', radiusKm: 1, lat: 37.5768, lng: 126.9862 },
  { id: 'seochon', name: '서촌', station: '경복궁역', region: '도심', radiusKm: 1, lat: 37.5758, lng: 126.9735 },
  { id: 'myeongdong', name: '명동', station: '명동역', region: '도심', radiusKm: 1, lat: 37.5609, lng: 126.9864 },
  { id: 'hyehwa', name: '혜화', station: '혜화역', region: '도심', radiusKm: 1, lat: 37.5821, lng: 127.002 },
  { id: 'itaewon', name: '이태원', station: '이태원역', region: '도심', radiusKm: 1, lat: 37.5345, lng: 126.9944 },
  { id: 'samgakji', name: '삼각지', station: '삼각지역', region: '도심', radiusKm: 1, lat: 37.5355, lng: 126.9739 },
  { id: 'gangnam', name: '강남', station: '강남역', region: '강남', radiusKm: 1, lat: 37.4975, lng: 127.028 },
  { id: 'sinsa', name: '신사', station: '신사역', region: '강남', radiusKm: 1.5, lat: 37.516, lng: 127.0196 },
  { id: 'apgujeong', name: '압구정로데오', station: '압구정로데오역', region: '강남', radiusKm: 1, lat: 37.5278, lng: 127.0407 },
  { id: 'samseong', name: '삼성', station: '삼성역', region: '강남', radiusKm: 2, lat: 37.5088, lng: 127.0631 },
  { id: 'yangjae', name: '양재', station: '양재역', region: '강남', radiusKm: 1.5, lat: 37.4843, lng: 127.0345 },
  { id: 'jamsil', name: '잠실', station: '잠실역', region: '강남', radiusKm: 1, lat: 37.5132, lng: 127.1001 },
  { id: 'seokchon', name: '석촌', station: '석촌역', region: '강남', radiusKm: 1, lat: 37.5053, lng: 127.1071 },
  { id: 'gangdong', name: '강동', station: '강동역', region: '강남', radiusKm: 2.5, lat: 37.5358, lng: 127.1326 },
  { id: 'yeouido', name: '여의도', station: '여의도역', region: '서남', radiusKm: 2.5, lat: 37.5217, lng: 126.9243 },
  { id: 'mullae', name: '문래', station: '문래역', region: '서남', radiusKm: 1.5, lat: 37.5184, lng: 126.8949 },
  { id: 'guro', name: '구로', station: '구로역', region: '서남', radiusKm: 2.5, lat: 37.5034, lng: 126.8825 },
  { id: 'gasan', name: '가산', station: '가산디지털단지역', region: '서남', radiusKm: 3, lat: 37.481, lng: 126.8827 },
  { id: 'seouldae', name: '서울대입구', station: '서울대입구역', region: '서남', radiusKm: 2, lat: 37.4812, lng: 126.9527 },
  { id: 'noryangjin', name: '노량진', station: '노량진역', region: '서남', radiusKm: 2, lat: 37.5139, lng: 126.9418 },
  { id: 'magok', name: '마곡', station: '마곡나루역', region: '서남', radiusKm: 1.5, lat: 37.5662, lng: 126.8278 },
  { id: 'omokgyo', name: '오목교', station: '오목교역', region: '서남', radiusKm: 2, lat: 37.5246, lng: 126.8751 },
] as const satisfies AreaInfo[]

export type Area = (typeof AREAS)[number]
export type Region = (typeof REGIONS)[number]

/** 반경 안에 있는 동네 중 역이 가장 가까운 곳 */
export const areaAt = (point: Point): Area | undefined =>
  AREAS.filter((area) => straightKm(area, point) <= area.radiusKm).sort((a, b) => straightKm(a, point) - straightKm(b, point))[0]
