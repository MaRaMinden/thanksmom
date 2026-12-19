import { expect, type Page } from '@playwright/test';

export async function login(page: Page) {
	await page.goto('/login');
	await page.getByLabel('Password').fill('test');
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page).toHaveURL('/');
}

/** Creates a blank decision from the home page and lands on its workspace. */
export async function createDecision(page: Page, title: string) {
	await page.goto('/');
	await page.getByLabel('Title', { exact: true }).fill(title);
	await page.getByRole('button', { name: 'Create decision' }).click();
	await expect(page).toHaveURL(/\/d\/[0-9a-f-]{36}/);
	await expect(page.getByTestId('workspace-title')).toHaveText(title);
	return page.url().split('/d/')[1].split('?')[0];
}

export async function openTab(
	page: Page,
	name: 'Setup' | 'Weights' | 'Options' | 'Rate' | 'Results' | 'Decide'
) {
	await page.getByRole('tab', { name }).click();
	await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
}

export async function addOption(page: Page, name: string) {
	await page.getByLabel('New option name').fill(name);
	await page.getByRole('button', { name: 'Add option' }).click();
}

export async function addCriterion(page: Page, name: string) {
	await page.getByLabel('New criterion name').fill(name);
	await page.getByRole('button', { name: 'Add criterion' }).click();
}

export const saved = (page: Page) => expect(page.getByTestId('save-indicator')).toHaveText('Saved');

/** SPEC fixture F1, entered through the UI: options A, B, C; criteria Price, Quality, Support. */
export async function buildF1(page: Page) {
	await openTab(page, 'Setup');
	for (const c of ['Price', 'Quality', 'Support']) await addCriterion(page, c);

	const items = page.getByTestId('criterion-item');
	const price = items.nth(0);
	await price.getByLabel('Type').selectOption('raw');
	await price.getByLabel('Unit (optional)').fill('€');
	await price.getByLabel('Worst value (0 %)').fill('1000');
	await price.getByLabel('Best value (100 %)').fill('0');
	await price.getByLabel('Must-have', { exact: true }).check();
	await price.getByLabel('Must-have threshold').fill('800');
	const support = items.nth(2);
	await support.getByLabel('Worst value (0 %)').fill('0');
	await support.getByLabel('Best value (100 %)').fill('10');
	await saved(page);

	await openTab(page, 'Weights');
	await page.getByTestId('weight-input-0').fill('50');
	await page.getByTestId('weight-input-1').fill('30');
	await page.getByTestId('weight-input-2').fill('20');
	await saved(page);

	await openTab(page, 'Options');
	for (const o of ['A', 'B', 'C']) await addOption(page, o);
	await saved(page);

	await openTab(page, 'Rate');
	// [option][criterion] = value, optional min, max
	const table: [string, string, number, number?, number?][] = [
		['A', 'Price', 600],
		['A', 'Quality', 4, 3, 5],
		['A', 'Support', 5],
		['B', 'Price', 400],
		['B', 'Quality', 3],
		['B', 'Support', 8, 6, 9],
		['C', 'Price', 900],
		['C', 'Quality', 5],
		['C', 'Support', 10]
	];
	for (const [o, c, v, min, max] of table) {
		await page.getByRole('button', { name: `Rate ${o} on ${c}` }).click();
		const panel = page.getByTestId('rating-panel');
		await panel.getByLabel('Value').fill(String(v));
		if (min !== undefined) await panel.getByLabel('Min').fill(String(min));
		if (max !== undefined) await panel.getByLabel('Max').fill(String(max));
	}
	await expect(page.getByTestId('rating-count')).toHaveText('9 of 9 ratings');
	await saved(page);
}
