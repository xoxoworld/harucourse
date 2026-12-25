import type { MetadataRoute } from 'next'
import { SITE_URL } from '../lib/site'

/** 공유한 코스(/s)는 막지 않는다. 막으면 검색 로봇이 그 화면의 noindex를 읽지 못한다. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: ['/api/', '/courses', '/popups'] }, sitemap: `${SITE_URL}/sitemap.xml` }
}
