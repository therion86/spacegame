import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  timeout: 240_000, // WebGL läuft im Container per Software (SwiftShader); Systemansicht braucht je nach Last länger
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: {
    baseURL: process.env.AETERNIS_URL || 'http://localhost:8742',
    viewport: { width: 1600, height: 900 },
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
});
