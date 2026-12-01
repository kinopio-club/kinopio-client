// Used by `npm run desktop`, runs `tauri dev` with the dev app pointed at your tailnet url
// (VITE_DEV_HOST in .env.local), which `tailscale serve` forwards to `npm run dev`. See README

import { spawn } from 'child_process'

const host = process.env.VITE_DEV_HOST
if (!host) {
  console.error('🚒 VITE_DEV_HOST is missing from .env.local, see README')
  process.exit(1)
}
const config = JSON.stringify({ build: { devUrl: `https://${host}` } })
const tauri = spawn('node', ['node_modules/@tauri-apps/cli/tauri.js', 'dev', '--runner', './dev-runner.sh', '--config', config], { stdio: 'inherit' })
tauri.on('exit', code => process.exit(code ?? 0))
