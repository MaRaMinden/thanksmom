<script lang="ts">
	import { goto, invalidate } from '$app/navigation';
	import { t } from '$lib/i18n';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';

	let { data } = $props();
	let title = $state('');
	import { page } from '$app/state';
	let templateId = $state(page.url.searchParams.get('template') ?? '');
	let busy = $state(false);
	let error = $state(false);
	let toDelete = $state<{ id: string; title: string } | null>(null);
	let confirmOpen = $state(false);

	async function call(url: string, init: RequestInit) {
		const res = await fetch(url, init);
		if (!res.ok) throw new Error(String(res.status));
		return res.json();
	}

	async function create(e: Event) {
		e.preventDefault();
		busy = true;
		error = false;
		try {
			const out = await call('/api/decisions', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ title, templateId: templateId || undefined })
			});
			await invalidate('app:decisions');
			await goto(`/d/${out.id}`);
		} catch {
			error = true;
			busy = false;
		}
	}

	async function duplicate(id: string) {
		error = false;
		try {
			await call(`/api/decisions/${id}/duplicate`, { method: 'POST' });
			await invalidate('app:decisions');
		} catch {
			error = true;
		}
	}

	async function remove() {
		if (!toDelete) return;
		error = false;
		try {
			await call(`/api/decisions/${toDelete.id}`, { method: 'DELETE' });
			await invalidate('app:decisions');
		} catch {
			error = true;
		}
	}
	const date = (iso: string) => new Date(iso).toLocaleDateString('en-CA');
</script>

<svelte:head><title>{t('app.name')}</title></svelte:head>

<main class="max-w-4xl space-y-8 p-6">
	<header>
		<h1 class="text-2xl font-semibold">{t('app.name')}</h1>
		<p class="text-slate-700">{t('app.tagline')}</p>
	</header>

	<section aria-labelledby="new-h" class="rounded border bg-white p-4">
		<h2 id="new-h" class="text-lg font-semibold">{t('home.new.title')}</h2>
		<form class="mt-2 grid gap-3 sm:grid-cols-[2fr_2fr_auto] sm:items-end" onsubmit={create}>
			<label>
				<span class="block text-sm">{t('home.new.name')}</span>
				<input class="w-full rounded border px-2 py-1" bind:value={title} data-testid="new-title" />
			</label>
			<label>
				<span class="block text-sm">{t('home.new.template')}</span>
				<select class="w-full rounded border px-2 py-1" bind:value={templateId}>
					<option value="">{t('home.new.blank')}</option>
					{#each data.templates as tpl (tpl.id)}
						<option value={tpl.id}>{tpl.name}</option>
					{/each}
				</select>
			</label>
			<button class="rounded bg-blue-700 px-3 py-1 text-white" disabled={busy}>
				{t('home.new.create')}
			</button>
		</form>
	</section>

	{#if error}
		<p role="alert" class="text-red-700">{t('common.error')}</p>
	{/if}

	{#if data.decisions.length === 0}
		<p class="text-slate-700">{t('list.empty')}</p>
	{:else}
		<ul class="space-y-2" aria-label={t('list.label')} data-testid="decision-list">
			{#each data.decisions as d (d.id)}
				<li class="flex flex-wrap items-center justify-between gap-2 rounded border bg-white p-3">
					<div>
						<a href={`/d/${d.id}`} class="font-medium text-blue-800 underline">{d.title}</a>
						<span class="ml-2 rounded bg-slate-200 px-1.5 text-xs">{t(`status.${d.status}`)}</span>
						<p class="text-sm text-slate-700">
							{t('home.counts', { options: d.optionCount, criteria: d.criteriaCount })} ·
							{t('home.updated', { date: date(d.updatedAt) })}
						</p>
					</div>
					<div class="flex gap-2">
						<button
							class="rounded border px-2 py-1 text-sm"
							aria-label={t('home.duplicateLabel', { title: d.title })}
							onclick={() => duplicate(d.id)}
						>
							{t('home.duplicate')}
						</button>
						<button
							class="rounded border border-red-700 px-2 py-1 text-sm text-red-700"
							aria-label={t('home.deleteLabel', { title: d.title })}
							onclick={() => {
								toDelete = { id: d.id, title: d.title };
								confirmOpen = true;
							}}
						>
							{t('common.delete')}
						</button>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</main>

<ConfirmDialog
	bind:open={confirmOpen}
	title={t('home.delete.title')}
	message={t('home.delete.message', { title: toDelete?.title ?? '' })}
	onconfirm={remove}
/>
