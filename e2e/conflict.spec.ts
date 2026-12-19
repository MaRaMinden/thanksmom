import { expect, test } from '@playwright/test';
import { createDecision, login, saved } from './helpers';

test('conflict (E2E 3b): a stale tab shows the "changed elsewhere" notice and reloads', async ({
	page
}) => {
	await login(page);
	const id = await createDecision(page, 'Conflict test');
	const other = await page.context().newPage();
	await other.goto(`/d/${id}`);
	await expect(other.getByTestId('workspace-title')).toHaveText('Conflict test');

	await page.getByTestId('decision-title').fill('Title from tab one');
	await saved(page);

	await other.getByTestId('decision-title').fill('Title from tab two');
	const notice = other.getByTestId('conflict-notice');
	await expect(notice).toContainText('This decision was changed elsewhere — reload');
	await notice.getByRole('button', { name: 'Reload' }).click();
	await expect(other.getByTestId('decision-title')).toHaveValue('Title from tab one');
	await expect(other.getByTestId('conflict-notice')).toHaveCount(0);
});
