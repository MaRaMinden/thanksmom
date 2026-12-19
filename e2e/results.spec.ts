import { expect, test } from '@playwright/test';
import { buildF1, createDecision, login, openTab, saved } from './helpers';

test('full flow (E2E 2): F1 through the UI ranks B first, excludes C, shows A’s range', async ({
	page
}) => {
	await login(page);
	await createDecision(page, 'F1 flow');
	await buildF1(page);

	await openTab(page, 'Results');
	const rows = page.getByTestId('ranking-row');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0)).toContainText('B');
	await expect(rows.nth(0)).toContainText('61.0');
	await expect(rows.nth(1)).toContainText('A');
	await expect(rows.nth(1)).toContainText('52.5');
	await expect(rows.nth(1)).toContainText('45.0–60.0');
	await expect(page.getByTestId('excluded')).toContainText('C');
	await expect(page.getByTestId('excluded')).toContainText('Price');
	await expect(page.getByTestId('score-chart')).toBeVisible();
	await expect(page.getByTestId('contribution-chart')).toBeVisible();
	await expect(page.getByTestId('stability-row')).toHaveCount(3);
	await expect(page.getByTestId('seed')).toHaveText('Monte Carlo seed: 42');

	await page.getByRole('button', { name: 'Re-run with new seed' }).click();
	await expect(page.getByTestId('seed')).not.toHaveText('Monte Carlo seed: 42');
	await saved(page);
});

test('what-if (E2E 5): live, reset restores, nothing persists', async ({ page }) => {
	await login(page);
	await createDecision(page, 'What-if flow');
	await buildF1(page);
	await openTab(page, 'Results');
	const rows = page.getByTestId('ranking-row');
	await expect(rows.nth(0)).toContainText('B');

	await page.getByTestId('whatif-slider-1').fill('90');
	await expect(page.getByTestId('whatif-pct-1')).toHaveText('56.3 % of total');
	await expect(page.getByTestId('whatif-banner')).toBeVisible();
	await expect(rows.nth(0)).toContainText('A');
	await expect(rows.nth(0)).toContainText('60.9');
	await expect(rows.nth(1)).toContainText('56.9');

	await page.getByRole('button', { name: 'Reset' }).click();
	await expect(rows.nth(0)).toContainText('B');
	await expect(rows.nth(0)).toContainText('61.0');
	await expect(page.getByTestId('whatif-banner')).toHaveCount(0);

	// Moving a slider again and reloading: stored weights are unchanged.
	await page.getByTestId('whatif-slider-1').fill('90');
	await expect(rows.nth(0)).toContainText('A');
	await saved(page);
	await page.reload();
	await openTab(page, 'Results');
	await expect(page.getByTestId('ranking-row').nth(0)).toContainText('B');
	await openTab(page, 'Weights');
	await expect(page.getByTestId('weight-input-1')).toHaveValue('30');

	// Apply as direct weights asks for confirmation, then persists.
	await openTab(page, 'Results');
	await page.getByTestId('whatif-slider-1').fill('90');
	await page.getByRole('button', { name: 'Apply as direct weights' }).click();
	await page.getByTestId('confirm-ok').click();
	await expect(page.getByTestId('whatif-banner')).toHaveCount(0);
	await expect(page.getByTestId('ranking-row').nth(0)).toContainText('A');
	await saved(page);
	await openTab(page, 'Weights');
	await expect(page.getByTestId('weight-input-1')).toHaveValue('90');
});
