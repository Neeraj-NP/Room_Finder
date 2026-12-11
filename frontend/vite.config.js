import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In dev, API calls go to the Flask server on :5000.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://127.0.0.1:5000' },
  },
})
