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
	name: 'Setup' | 'Weights' | 'Rate' | 'Results' | 'Decide'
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
