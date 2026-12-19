import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { addCriterion, addOption, createDecision, login, openTab, saved } from './helpers';

const PDF = 'e2e/fixtures/evidence.pdf';

test('evidence (E2E 3): justification, link and PDF persist across reload; download is identical', async ({
	page
}) => {
	await login(page);
	await createDecision(page, 'Evidence test');
	await addCriterion(page, 'Quality');
	await openTab(page, 'Options');
	await addOption(page, 'A');
	await saved(page);

	await openTab(page, 'Rate');
	await expect(page.getByTestId('rating-count')).toHaveText('0 of 1 ratings');
	await page.getByRole('button', { name: 'Rate A on Quality' }).click();
	const panel = page.getByTestId('rating-panel');
	await expect(panel.getByRole('heading', { name: 'A × Quality' })).toBeVisible();

	// Live validation: scale range 1–5.
	await panel.getByLabel('Value').fill('9');
	await expect(panel.getByRole('alert')).toContainText('Must be within 1 to 5');
	await panel.getByLabel('Value').fill('4');
	await expect(panel.getByRole('alert')).toHaveCount(0);
	// New rating starts with min = max = value.
	await expect(panel.getByLabel('Min')).toHaveValue('4');
	await expect(panel.getByLabel('Max')).toHaveValue('4');
	await panel.getByLabel('Min').fill('5');
	await expect(panel.getByRole('alert')).toContainText(
		'Min must be less than or equal to the value'
	);
	await panel.getByLabel('Min').fill('3');
	await panel.getByLabel('Max').fill('5');
	await expect(page.getByTestId('rating-count')).toHaveText('1 of 1 ratings');

	await panel.getByLabel('Confidence').selectOption('high');
	await panel.getByLabel('Justification (Markdown)').fill('Great **docs** and support');
	await panel.getByRole('button', { name: 'Preview' }).click();
	await expect(panel.getByTestId('justification-preview').locator('strong')).toHaveText('docs');
	await panel.getByRole('button', { name: 'Write' }).click();

	await panel.getByLabel('Link URL').fill('https://example.com/review');
	await panel.getByLabel('Link title (optional)').fill('Review');
	await panel.getByRole('button', { name: 'Add link' }).click();
	await panel.getByTestId('rating-upload').setInputFiles(PDF);
	await expect(panel.getByRole('link', { name: 'Download evidence.pdf' })).toBeVisible();
	await saved(page);

	await page.reload();
	await openTab(page, 'Rate');
	const cell = page.getByTestId('cell-0-0');
	await expect(cell.getByTestId('cell-value')).toHaveText('4');
	await expect(cell).toContainText('3–5');
	await cell.click();
	const p2 = page.getByTestId('rating-panel');
	await expect(p2.getByLabel('Justification (Markdown)')).toHaveValue('Great **docs** and support');
	await expect(p2.getByRole('link', { name: 'Review' })).toHaveAttribute(
		'href',
		'https://example.com/review'
	);
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		p2.getByRole('link', { name: 'Download evidence.pdf' }).click()
	]);
	expect(download.suggestedFilename()).toBe('evidence.pdf');
	const bytes = readFileSync((await download.path())!);
	expect(bytes.equals(readFileSync(PDF))).toBe(true);

	// Delete the file: gone after reload.
	await p2.getByRole('button', { name: 'Delete file evidence.pdf' }).click();
	await expect(p2.getByText('No files.')).toBeVisible();
	await saved(page);
	await page.reload();
	await openTab(page, 'Rate');
	await page.getByTestId('cell-0-0').click();
	await expect(page.getByTestId('rating-panel').getByText('No files.')).toBeVisible();
});
