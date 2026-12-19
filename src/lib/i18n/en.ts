export const en = {
	'app.name': 'Thanksmom',
	'app.tagline': 'Structured, evidence-based decisions',
	'greeting.hello': 'Hello, {name}'
} as const;

export type Messages = { [K in keyof typeof en]: string };
