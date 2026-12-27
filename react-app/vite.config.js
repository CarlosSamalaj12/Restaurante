import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

function resolveBuildVersion() {
  let majorMinor = '1.0'
  try {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'))
    const parts = String(pkg.version || '1.0.0').split('.')
    if (parts.length >= 2) majorMinor = `${parts[0]}.${parts[1]}`
  } catch {}

  let commitCount = '0'
  let hash = 'dev'
  try {
    commitCount = execSync('git rev-list --count HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim() || '0'
    hash = execSync('git rev-parse --short HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim() || 'dev'
  } catch {}

  const version = `v${majorMinor}.${commitCount}`
  const buildTime = new Date().toISOString()
  const buildId = `${version}-${hash}-${Date.now().toString(36)}`
  return {
    version,
    commitCount: Number(commitCount) || 0,
    hash,
    buildTime,
    buildId,
  }
}

function appVersionPlugin(buildMeta) {
  return {
    name: 'samapos-app-version',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist')
      if (!fs.existsSync(distDir)) return

      // 1. Escribir dist/version.json para detección automática en clientes
      const versionJsonPath = path.join(distDir, 'version.json')
      fs.writeFileSync(versionJsonPath, JSON.stringify(buildMeta, null, 2) + '\n', 'utf8')

      // 2. Actualizar CACHE_NAME dentro de dist/sw.js (sin modificar public/sw.js)
      const distSwPath = path.join(distDir, 'sw.js')
      if (fs.existsSync(distSwPath)) {
        const swContent = fs.readFileSync(distSwPath, 'utf8')
        const updatedSw = swContent.replace(
          /const\s+CACHE_NAME\s*=\s*['"][^'"]+['"]/,
          `const CACHE_NAME = 'samapos-pwa-${buildMeta.buildId}'`
        )
        fs.writeFileSync(distSwPath, updatedSw, 'utf8')
      }

      console.log(`\n[SamaPos Build] Versión generada: ${buildMeta.version} (${buildMeta.hash}) · ${buildMeta.buildTime}\n`)
    },
  }
}

const buildMeta = resolveBuildVersion()

export default defineConfig({
  plugins: [react(), appVersionPlugin(buildMeta)],
  define: {
    __APP_VERSION__: JSON.stringify(buildMeta.version),
    __APP_BUILD_HASH__: JSON.stringify(buildMeta.hash),
    __APP_BUILD_TIME__: JSON.stringify(buildMeta.buildTime),
    __APP_BUILD_ID__: JSON.stringify(buildMeta.buildId),
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('xlsx')) {
              return 'vendor-xlsx';
            }
            if (id.includes('socket.io-client')) {
              return 'vendor-socket';
            }
            if (id.includes('framer-motion')) {
              return 'vendor-motion';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) {
              return 'vendor-react';
            }
            return 'vendor-common';
          }
        }
      }
    }
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
        xfwd: true
      },
      '/uploads': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
        xfwd: true
      },
      '/socket.io': {
        target: 'http://127.0.0.1:3000',
        ws: true,
        changeOrigin: true,
        xfwd: true
      }
    }
  }
})
