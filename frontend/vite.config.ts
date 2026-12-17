import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    {
      name: 'demo-privacy',
      transformIndexHtml(html) {
        if (mode !== 'demo') return html
        return html.replace('<head>', `<head>
    <meta name="referrer" content="no-referrer">
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; connect-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:">`)
      },
    },
  ],
  // The public build must never import personal VITE_* settings.
  ...(mode === 'demo' ? {
    base: '/interntrack-ai/',
    envDir: false as const,
    envPrefix: 'INTERNTRACK_PUBLIC_',
    publicDir: false as const,
  } : {}),
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
}))
