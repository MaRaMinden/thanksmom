import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { buildF1, createDecision, login, openTab } from './helpers';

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

test('accessibility (E2E 9): list, results tab and share page have no serious violations', async ({
	page,
	browser
}) => {
	await login(page);

	// Empty-state variants of the main screens.
	await page.goto('/templates');
	await expectNoSeriousViolations(page);

	await createDecision(page, 'A11y decision');
	await openTab(page, 'Results');
	await expectNoSeriousViolations(page); // empty results state
	await buildF1(page);
	for (const tab of ['Setup', 'Weights', 'Options', 'Rate'] as const) {
		await openTab(page, tab);
		await expectNoSeriousViolations(page);
	}
	await openTab(page, 'Results');
	await expect(page.getByTestId('score-chart')).toBeVisible();
	await expect(page.getByTestId('contribution-chart')).toBeVisible();
	await expectNoSeriousViolations(page);
	await openTab(page, 'Decide');
	await page.getByRole('button', { name: 'Create share link' }).click();
	const url = await page.getByTestId('share-url').inputValue();
	await expectNoSeriousViolations(page);

	await page.goto('/');
	await expect(page.getByTestId('decision-list')).toBeVisible();
	await expectNoSeriousViolations(page);

	const ctx = await browser.newContext();
	const pub = await ctx.newPage();
	await pub.goto(url);
	await expect(pub.getByTestId('shared-report')).toBeVisible();
	await expectNoSeriousViolations(pub);
	await ctx.close();
});

test('375 px layout: no horizontal page overflow on list, rate and results', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await login(page);
	const overflow = () =>
		page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
	expect(await overflow()).toBeLessThanOrEqual(0);
	await createDecision(page, 'Mobile');
	await buildF1(page);
	for (const tab of ['Setup', 'Weights', 'Options', 'Rate', 'Results', 'Decide'] as const) {
		await openTab(page, tab);
		expect(await overflow(), tab).toBeLessThanOrEqual(0);
	}
});
