import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  use: { baseURL: 'http://localhost:5173', launchOptions: { executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' } },
  webServer: [
    {
      command: 'cd ../backend && DATABASE_URL=sqlite:////tmp/hawkflow-e2e.db SEED_SAMPLES=true /home/user/.venv/bin/uvicorn app.main:app --port 8000',
      url: 'http://localhost:8000/api/v1/health',
      reuseExistingServer: true,
    },
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
  ],
});
