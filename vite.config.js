import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages serves this repository at /LuaGen/.
export default defineConfig({
  base: '/LuaGen/',
  plugins: [react()],
  server: { host: '0.0.0.0' }
})
