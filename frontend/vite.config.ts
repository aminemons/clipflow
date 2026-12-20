import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'clipflow-offline-assets',
      async writeBundle({ dir }) {
        if (!dir) throw new Error('Clipflow requires a build output directory')
        const assets = (await readdir(join(dir, 'assets'), { withFileTypes: true }))
          .filter(entry => entry.isFile() && /\.(css|js)$/.test(entry.name))
          .map(entry => '/assets/' + entry.name)
          .sort()
        await writeFile(join(dir, 'clipflow-assets.json'), JSON.stringify(assets))
      },
    },
  ],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8767' }
  },
  build: {
    rollupOptions: { input: { legacy: 'index.html', browser: 'browser.html', studio: 'studio.html' } },
  },
})
