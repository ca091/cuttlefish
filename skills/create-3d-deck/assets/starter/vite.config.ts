import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: false,
  plugins: mode === 'single' ? [viteSingleFile()] : [],
}))
