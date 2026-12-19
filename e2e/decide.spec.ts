import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { buildF1, createDecision, login, openTab, saved } from './helpers';

test('decide and share (E2E 6): lock, public report in an unauthenticated context, revoke ⇒ 404', async ({
	page,
	browser
}) => {
	await login(page);
	await createDecision(page, 'Shared decision');
	await buildF1(page);

	await openTab(page, 'Decide');
	// Default choice is the top-ranked option, so no "differs" note.
	await expect(page.getByLabel('Chosen option')).toHaveValue(/.+/);
	await expect(page.getByLabel('Chosen option')).toContainText('B (top-ranked)');
	await expect(page.getByTestId('differs-note')).toHaveCount(0);
	await page.getByLabel('Chosen option').selectOption({ label: 'A' });
	await expect(page.getByTestId('differs-note')).toContainText(
		'differs from the top-ranked option (B)'
	);
	await page.getByLabel('Chosen option').selectOption({ label: 'B (top-ranked)' });
	await expect(page.getByTestId('differs-note')).toHaveCount(0);

	await page.getByLabel('Decision note (Markdown)').fill('B is cheapest and good enough.');
	await page.getByRole('button', { name: 'Mark as decided' }).click();
	await expect(page.getByTestId('decided-on')).toBeVisible();
	await saved(page);

	// Editing controls are disabled while decided.
	await expect(page.getByLabel('Chosen option')).toBeDisabled();
	await openTab(page, 'Setup');
	await expect(page.getByTestId('decision-title')).toBeDisabled();
	await openTab(page, 'Decide');

	await page.getByRole('button', { name: 'Create share link' }).click();
	const url = await page.getByTestId('share-url').inputValue();
	expect(url).toMatch(/\/s\/[A-Za-z0-9_-]{43}$/);

	// Unauthenticated context: no cookies from the logged-in page.
	const anon = await browser.newContext();
	const shared = await anon.newPage();
	const res = await shared.goto(url);
	expect(res?.status()).toBe(200);
	await expect(shared.getByRole('heading', { name: 'Shared decision', level: 1 })).toBeVisible();
	await expect(shared.getByText('Decided on')).toBeVisible();
	await expect(shared.getByText('B is cheapest and good enough.')).toBeVisible();
	await expect(shared.getByTestId('score-chart')).toBeVisible();
	await expect(shared.getByTestId('sidebar-list')).toHaveCount(0);
	await expect(shared.getByRole('navigation')).toHaveCount(0);
	await expect(shared.locator('a[href^="/d/"]')).toHaveCount(0);

	// Revoke: the old link is gone.
	await page.getByRole('button', { name: 'Revoke link' }).click();
	await expect(page.getByRole('button', { name: 'Create share link' })).toBeVisible();
	const gone = await shared.goto(url);
	expect(gone?.status()).toBe(404);
	await anon.close();

	// Reopen unlocks editing.
	await page.getByRole('button', { name: 'Reopen' }).click();
	await saved(page);
	await openTab(page, 'Setup');
	await expect(page.getByTestId('decision-title')).toBeEnabled();
});

test('templates (E2E 7): from a built-in, save as template, list, delete own only', async ({
	page
}) => {
	await login(page);
	await page.goto('/');
	await page.getByLabel('Title', { exact: true }).fill('Flat hunt');
	await page.getByLabel('Start from').selectOption({ label: 'Choose an apartment' });
	await page.getByRole('button', { name: 'Create decision' }).click();
	await expect(page).toHaveURL(/\/d\/[0-9a-f-]{36}/);

	const items = page.getByTestId('criterion-item');
	await expect(items).toHaveCount(5);
	await expect(items.nth(0).locator('input[type=text], input:not([type])').first()).toHaveValue(
		'Rent'
	);
	await expect(items.nth(0).getByLabel('Must-have', { exact: true })).toBeChecked();
	await expect(items.nth(0).getByLabel('Must-have threshold')).toHaveValue('1200');

	await openTab(page, 'Decide');
	await page.getByLabel('Template name').fill('My apartment template');
	await page.getByRole('button', { name: 'Save template' }).click();
	await expect(page.getByText('Template saved.')).toBeVisible();

	await page.goto('/templates');
	const mine = page.getByTestId('templates-mine');
	await expect(mine).toContainText('My apartment template');
	await expect(page.getByTestId('templates-builtin')).toContainText('Choose a job offer');
	// Only user templates can be deleted.
	await expect(page.getByRole('button', { name: /Delete template Choose/ })).toHaveCount(0);
	await page.getByRole('button', { name: 'Delete template My apartment template' }).click();
	await page.getByTestId('confirm-ok').click();
	await expect(mine).toHaveCount(0);
});

test('markdown download (E2E 8): file name pattern and ranking row', async ({ page }) => {
	await login(page);
	await createDecision(page, 'MD download');
	await buildF1(page);
	await openTab(page, 'Decide');

	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('link', { name: 'Download report (Markdown)' }).click()
	]);
	expect(download.suggestedFilename()).toMatch(/^md-download-\d{4}-\d{2}-\d{2}\.md$/);
	const body = readFileSync(await download.path(), 'utf8');
	expect(body).toContain('| 1 | B |');
	expect(body).toContain('# MD download');
});
