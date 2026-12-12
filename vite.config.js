import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // The site is served from the custom domain root, not /LuaGen/.
  base: '/',
  plugins: [react()],
  server: { host: '0.0.0.0' }
})
