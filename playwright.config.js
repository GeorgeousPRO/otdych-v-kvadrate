import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:8741/otdych-v-kvadrate/';
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  workers: 2,
  webServer: {
    command: 'python3 -m http.server 8741 --bind 127.0.0.1 --directory .site',
    stderr: "ignore",
    url: baseURL,
    timeout: 15000
  },
  use: {
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    baseURL,
    locale: 'ru-RU',
    timezoneId: 'Europe/Minsk',
    reducedMotion: 'reduce'
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } }
  ]
});
