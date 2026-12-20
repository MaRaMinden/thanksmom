import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addCriterion, createDecision, login, openTab, saved } from './helpers';

async function expectNoSeriousViolations(page: Page) {
	await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)));
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
		.analyze();
	const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
	expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual(
		[]
	);
}

async function noHorizontalOverflow(page: Page) {
	const over = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(over).toBeLessThanOrEqual(0);
}

/** Builds groups "Quality" (Look, Feel, Tone) and "Cost" (Price, Support) through the UI. */
async function buildGroups(page: Page) {
	await openTab(page, 'Setup');
	for (const c of ['Look', 'Feel', 'Tone', 'Price', 'Support']) await addCriterion(page, c);
	await page.getByLabel('New group name').fill('Cost');
	await page.getByRole('button', { name: 'Add group' }).click();
	await page.getByTestId('group-name').first().fill('Quality');
	const items = page.getByTestId('criterion-item');
	await items
		.nth(3)
		.getByRole('combobox', { name: 'Group', exact: true })
		.selectOption({ label: 'Cost' });
	await items
		.nth(3)
		.getByRole('combobox', { name: 'Group', exact: true })
		.selectOption({ label: 'Cost' });
	await saved(page);
}

test('groups (issue #1): two-level pairwise weights, per-matrix CR, modes keep stored weights', async ({
	page
}) => {
	await login(page);
	await createDecision(page, 'Groups test');
	await buildGroups(page);
	const sections = page.getByTestId('group-section');
	await expect(sections).toHaveCount(2);
	await expect(sections.nth(0).getByTestId('criterion-item')).toHaveCount(3);
	await expect(sections.nth(1).getByTestId('criterion-item')).toHaveCount(2);

	await openTab(page, 'Weights');
	await page.getByLabel('Pairwise').check();
	// Groups: Quality is 3× as important as Cost (slider position 3).
	await expect(page.getByTestId('ahp-count-groups')).toHaveText('0 of 1 comparisons made');
	await page.getByTestId('ahp-slider-groups-0-1').fill('3');
	await expect(page.getByTestId('ahp-cr-groups')).toContainText('0.000');
	// Cost group stays all-equal. Quality group: Look ≫ Feel ≫ Tone ≫ Look (cyclic ⇒ CR 6.130).
	await page.getByTestId('ahp-slider-grp0-0-1').fill('0');
	await page.getByTestId('ahp-slider-grp0-1-2').fill('0');
	await page.getByTestId('ahp-slider-grp0-0-2').fill('8');
	await expect(page.getByTestId('ahp-cr-grp0')).toContainText('6.130');
	await expect(page.getByTestId('ahp-warning-grp0')).toContainText('contradict');
	await expect(page.getByTestId('ahp-warning-grp1')).toHaveCount(0);
	await expect(page.getByTestId('ahp-warning-groups')).toHaveCount(0);
	// Global = group weight × local: Quality 0.75 × 1/3 = 25 %, Cost 0.25 × 1/2 = 12.5 %.
	const list = page.getByTestId('ahp-weights');
	await expect(list).toContainText('Quality › Look: 25.0 %');
	await expect(list).toContainText('Quality › Tone: 25.0 %');
	await expect(list).toContainText('Cost › Price: 12.5 %');
	await saved(page);

	await page.reload();
	await openTab(page, 'Weights');
	await expect(page.getByLabel('Pairwise')).toBeChecked();
	await expect(page.getByTestId('ahp-weights')).toContainText('Cost › Support: 12.5 %');

	// Switching to direct mode leaves the stored direct weights (defaults) untouched.
	await page.getByLabel('Direct').check();
	await expect(page.getByTestId('group-weight-input-0')).toHaveValue('50');
	await expect(page.getByTestId('weight-input-0')).toHaveValue('50');
	await page.getByTestId('group-weight-input-0').fill('75');
	await page.getByTestId('group-weight-input-1').fill('25');
	await expect(page.getByTestId('group-weight-pct-0')).toHaveText('75.0 %');
	await expect(page.getByTestId('weight-pct-0')).toHaveText('25.0 %');
	await expect(page.getByTestId('weight-pct-3')).toHaveText('12.5 %');
	await page.getByLabel('Pairwise').check();
	await expect(page.getByTestId('ahp-weights')).toContainText('Quality › Feel: 25.0 %');
	await saved(page);

	// A group with criteria cannot be deleted; criteria keep their group on reload.
	await openTab(page, 'Setup');
	await expect(page.getByRole('button', { name: 'Delete: Cost' })).toBeDisabled();
});

test('groups: axe and 375 px layout on Setup and Weights', async ({ page }) => {
	await login(page);
	await createDecision(page, 'Groups a11y');
	await buildGroups(page);
	await openTab(page, 'Weights');
	await page.getByLabel('Pairwise').check();
	await page.getByTestId('ahp-slider-grp0-0-1').fill('2');
	for (const width of [1280, 375]) {
		await page.setViewportSize({ width, height: 900 });
		for (const tab of ['Setup', 'Weights'] as const) {
			await openTab(page, tab);
			await expectNoSeriousViolations(page);
			await noHorizontalOverflow(page);
		}
	}
	await openTab(page, 'Weights');
	await page.getByLabel('Direct').check();
	for (const width of [1280, 375]) {
		await page.setViewportSize({ width, height: 900 });
		await expectNoSeriousViolations(page);
		await noHorizontalOverflow(page);
	}
});
