import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Somente variáveis VITE_* chegam ao bundle — e TODAS são públicas.
export default defineConfig({
  plugins: [react()],
  build: { sourcemap: false },
})
