import react from '@vitejs/plugin-react'
import autoprefixer from 'autoprefixer'
import tailwindcss from 'tailwindcss'
import { defineConfig } from 'vite'
import tailwind from './tailwind.config.js'

export default defineConfig({
  root: 'renderer',
  base: './',
  plugins: [react()],
  css: { postcss: { plugins: [tailwindcss(tailwind), autoprefixer()] } },
  // 작은 파일을 data: 주소로 넣으면 CSP(default-src 'self')가 글꼴을 막는다.
  build: { outDir: '../dist/renderer', emptyOutDir: true, assetsInlineLimit: 0 },
})
