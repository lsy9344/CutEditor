import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // 순수 캔버스 엔진(konva)만 별도 청크로 분리한다.
        // react / react-dom / react-konva를 따로 쪼개면 Rollup CJS 상호참조로
        // 프로덕션 번들 초기화 순서가 꼬여 useLayoutEffect TypeError가 난다.
        manualChunks(id) {
          if (id.includes('node_modules/konva/')) {
            return 'vendor-konva'
          }
          return undefined
        },
      },
    },
  },
  server: {
    port: 3000,
    open: true
  }
})
