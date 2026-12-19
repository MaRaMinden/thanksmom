import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const sandboxChromium = '/opt/pw-browsers/chromium';
const executablePath =
	process.env.PW_CHROMIUM_PATH || (existsSync(sandboxChromium) ? sandboxChromium : undefined);
const dataDir = mkdtempSync(join(tmpdir(), 'thanksmom-e2e-'));

export default defineConfig({
	testDir: 'e2e',
	workers: 1,
	use: {
		baseURL: 'http://localhost:4173',
		launchOptions: { executablePath }
	},
	projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
	webServer: {
		command: 'npm run build && node build',
		port: 4173,
		reuseExistingServer: false,
		timeout: 180_000,
		env: {
			PORT: '4173',
			ORIGIN: 'http://localhost:4173',
			ADMIN_PASSWORD: 'test',
			BODY_SIZE_LIMIT: 'Infinity',
			DATA_DIR: dataDir
		}
	}
});
