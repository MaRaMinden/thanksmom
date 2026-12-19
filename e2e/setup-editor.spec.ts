import { expect, test } from '@playwright/test';
import { addCriterion, createDecision, login, openTab, saved } from './helpers';

test('criterion editor stays open while typing (after reload)', async ({ page }) => {
	await login(page);
	await createDecision(page, 'Editor stays open');
	await openTab(page, 'Setup');
	await addCriterion(page, 'Price');
	await saved(page);
	await page.reload();

	const item = page.getByTestId('criterion-item').first();
	await item.getByText('Edit details').click();
	const unit = item.getByLabel('Unit (optional)');
	await unit.pressSequentially('EUR');
	await expect(unit).toBeVisible();
	await expect(unit).toHaveValue('EUR');
	await expect(item.locator('details')).toHaveAttribute('open', '');
});
