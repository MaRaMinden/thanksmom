import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addCriterion, addOption, createDecision, login, openTab, saved } from './helpers';

const LONG = Array.from({ length: 12 }, (_, i) => `Line ${i + 1} of the **long** text`).join(
	'\n\n'
);

async function expectNoSeriousViolations(page: Page) {
	// Let slide-in/fade animations settle, so contrast is measured on the final colours.
	await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)));
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
		.analyze();
	const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
	expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual(
		[]
	);
}

test('criterion descriptions show in weights (both modes), the rate grid and the rating panel', async ({
	page
}) => {
	await login(page);
	await createDecision(page, 'Descriptions');
	await addCriterion(page, 'Reliability');
	await addCriterion(page, 'Cost');
	const items = page.getByTestId('criterion-item');
	await items
		.nth(0)
		.getByLabel('Criterion description (Markdown)')
		.fill(`Uptime **matters**\n\n${LONG}`);
	await saved(page);
	await openTab(page, 'Options');
	await addOption(page, 'Opt');
	await saved(page);

	await openTab(page, 'Weights');
	const direct = page.getByTestId('direct-weights');
	await expect(direct.locator('strong').first()).toHaveText('matters');
	await expect(page.getByTestId('criterion-desc')).toHaveCount(1); // Cost has none: no empty gap
	await expectNoSeriousViolations(page);

	const more = direct.getByRole('button', { name: 'Show more' });
	await expect(more).toHaveAttribute('aria-expanded', 'false');
	await more.click();
	await expect(direct.getByRole('button', { name: 'Show less' })).toHaveAttribute(
		'aria-expanded',
		'true'
	);

	await page.getByLabel('Pairwise').check();
	await expect(page.getByTestId('ahp-pairs').locator('strong').first()).toHaveText('matters');
	await expectNoSeriousViolations(page);

	await openTab(page, 'Rate');
	const info = page.getByRole('button', { name: 'Description of Reliability' });
	await expect(page.getByRole('button', { name: 'Description of Cost' })).toHaveCount(0);
	await expect(info).toHaveAttribute('aria-expanded', 'false');
	await info.click();
	await expect(page.getByTestId('rating-grid').locator('strong').first()).toHaveText('matters');
	await page.getByTestId('cell-0-0').click();
	await expect(page.getByTestId('rating-panel').locator('strong').first()).toHaveText('matters');
	await expectNoSeriousViolations(page);
});
