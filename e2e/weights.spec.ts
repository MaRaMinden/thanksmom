import { expect, test } from '@playwright/test';
import { addCriterion, createDecision, login, openTab, saved } from './helpers';

test('AHP (E2E 4): pairwise judgments show the CR warning; direct weights stay unchanged', async ({
	page
}) => {
	await login(page);
	await createDecision(page, 'AHP test');
	await addCriterion(page, 'Price');
	await addCriterion(page, 'Quality');
	await addCriterion(page, 'Support');
	await saved(page);

	await openTab(page, 'Weights');
	await page.getByTestId('weight-input-0').fill('70');
	await page.getByTestId('weight-input-1').fill('40');
	await expect(page.getByTestId('weight-pct-0')).toHaveText('43.8 %');
	await saved(page);

	// Pairwise: slider position = 16 − index of the value in 1/9…9. P/Q = 3 → 6, P/S = 1/2 → 9, Q/S = 4 → 5.
	await page.getByLabel('Pairwise').check();
	await expect(page.getByTestId('ahp-count')).toHaveText('0 of 3 comparisons made');
	await expect(page.getByTestId('ahp-words-0-1')).toHaveText(
		'Price and Quality are equally important'
	);
	await page.getByTestId('ahp-slider-0-1').fill('6');
	await page.getByTestId('ahp-slider-0-2').fill('9');
	await expect(page.getByTestId('ahp-words-0-2')).toHaveText(
		'Support is slightly more important than Price'
	);
	await page.getByTestId('ahp-slider-1-2').fill('5');
	await expect(page.getByTestId('ahp-count')).toHaveText('3 of 3 comparisons made');
	await expect(page.getByTestId('ahp-words-0-1')).toHaveText(
		'Price is moderately more important than Quality'
	);
	await expect(page.getByTestId('ahp-cr')).toHaveText('Consistency ratio (CR): 1.061');
	const warning = page.getByTestId('ahp-warning');
	await expect(warning).toContainText('contradict');
	await expect(warning).toContainText('Most inconsistent pair:');
	await expect(page.getByTestId('ahp-weights')).toContainText('Price: 37.7 %');
	await saved(page);

	await page.reload();
	await openTab(page, 'Weights');
	await expect(page.getByLabel('Pairwise')).toBeChecked();
	await page.getByLabel('Direct').check();
	await expect(page.getByTestId('weight-input-0')).toHaveValue('70');
	await expect(page.getByTestId('weight-input-1')).toHaveValue('40');
	await expect(page.getByTestId('weight-input-2')).toHaveValue('50');
	await expect(page.getByTestId('weight-pct-0')).toHaveText('43.8 %');
});

test('AHP toggle is disabled outside 2–10 criteria', async ({ page }) => {
	await login(page);
	await createDecision(page, 'Toggle test');
	await addCriterion(page, 'Only one');
	await openTab(page, 'Weights');
	await expect(page.getByLabel('Pairwise')).toBeDisabled();
	await expect(page.getByText('needs between 2 and 10 criteria')).toBeVisible();
});
