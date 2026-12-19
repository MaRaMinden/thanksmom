import { join } from 'node:path';

/** Environment configuration (SPEC §4). Read lazily so tests and hooks see current values. */
export const config = {
	get dataDir() {
		return process.env.DATA_DIR || './data';
	},
	get dbFile() {
		return join(this.dataDir, 'thanksmom.sqlite');
	},
	get filesDir() {
		return join(this.dataDir, 'files');
	},
	get adminPassword() {
		return process.env.ADMIN_PASSWORD || undefined;
	},
	get production() {
		return process.env.NODE_ENV === 'production';
	},
	get maxUploadBytes() {
		const mb = Number(process.env.MAX_UPLOAD_MB);
		return (Number.isFinite(mb) && mb > 0 ? mb : 20) * 1024 * 1024;
	}
};
