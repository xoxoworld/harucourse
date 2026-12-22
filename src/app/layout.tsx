import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '하루코스',
  description: '서울에서 하루를 보낼 코스를 짜는 앱',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  )
}
