export const en = {
	'app.name': 'Thanksmom',
	'app.tagline': 'Structured, evidence-based decisions',
	'greeting.hello': 'Hello, {name}',
	'banner.noPassword': 'No admin password set',
	'auth.logout': 'Log out',
	'login.title': 'Log in',
	'login.password': 'Password',
	'login.submit': 'Log in',
	'login.wrong': 'Wrong password',
	'login.tooMany': 'Too many failed attempts. Try again in a minute.',
	'list.empty': 'No thanksmomns yet.',
	'list.label': 'Thanksmomns'
} as const;

export type Messages = { [K in keyof typeof en]: string };
