import { en, type Messages } from './en';

export type MessageKey = keyof typeof en;

const messages: Messages = en;

/** Translate a key, substituting `{param}` placeholders. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
	const template = messages[key];
	if (!params) return template;
	return template.replace(/\{(\w+)\}/g, (m, name: string) =>
		name in params ? String(params[name]) : m
	);
}
