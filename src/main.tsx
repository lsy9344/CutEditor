import React from 'react'
import ReactDOM from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import App from './App.tsx'
import { AppErrorBoundary } from './ui/AppErrorBoundary'
import { DEFAULT_FONT, fontLoader } from './utils/fontLoader'
import { initGoogleAnalytics } from './utils/googleAnalytics'
import { installUiInteractionTracking } from './utils/uiInteractionTracking'
import { removeUrlDetails } from './utils/usageTracking'
import './components/components.css'

// 폰트 목록보다 먼저 넣은 글씨도 저장 때 기본 글꼴 파일을 기다리도록 이름만 등록한다(파일은 받지 않는다).
fontLoader.register([DEFAULT_FONT])

// 운영 주소에서만 GA를 켜고, 모든 버튼 클릭·슬라이더 변경·오류를 한곳에서 받는다.
initGoogleAnalytics()
installUiInteractionTracking()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
    <Analytics beforeSend={removeUrlDetails} />
    <SpeedInsights beforeSend={removeUrlDetails} />
  </React.StrictMode>,
)
