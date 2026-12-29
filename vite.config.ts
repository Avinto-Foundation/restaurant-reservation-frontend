import react from '@vitejs/plugin-react'
import { defineConfig, type ProxyOptions, type UserConfig } from 'vite'

const BACKEND = 'http://127.0.0.1:8000'

const toBackend: ProxyOptions = {
  target: BACKEND,
  changeOrigin: true,
  // "/api/../admin/" starts with /api/ too, so look at where the path really ends up.
  bypass(req) {
    const { pathname } = new URL(req.url ?? '/', BACKEND)
    if (!/^\/(api|media)\//.test(pathname)) return false // Answers 404.
  },
}

/** The live updates: only these two addresses, and only as a WebSocket. */
const LIVE = '^/ws/v1/(restaurants/[A-Za-z0-9_-]+|manage)/live/$'

const toLive: ProxyOptions = {
  target: BACKEND,
  changeOrigin: true,
  ws: true,
  // Never set rewriteWsOrigin: the backend checks which website is asking.
  bypass(req) {
    if (req.headers.upgrade?.toLowerCase() !== 'websocket') return false // Answers 404.
  },
}

/** Only for "npm run demo": the finished site and the API share one address. */
const demo: UserConfig = {
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api/v1') },
  preview: {
    port: 4173,
    strictPort: true,
    allowedHosts: ['.ngrok-free.app', '.ngrok-free.dev'],
    // Nothing else reaches the backend, so /admin stays private.
    proxy: { '/api/': toBackend, '/media/': toBackend, [LIVE]: toLive },
  },
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  ...(mode === 'demo' ? demo : {}),
}))
