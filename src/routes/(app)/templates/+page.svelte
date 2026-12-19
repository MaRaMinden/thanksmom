<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { t } from '$lib/i18n';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';

	let { data } = $props();
	let toDelete = $state<{ id: string; name: string } | null>(null);
	let confirmOpen = $state(false);
	let error = $state(false);

	const builtin = $derived(data.templates.filter((x) => x.builtin));
	const mine = $derived(data.templates.filter((x) => !x.builtin));

	async function remove() {
		if (!toDelete) return;
		error = false;
		const res = await fetch(`/api/templates/${toDelete.id}`, { method: 'DELETE' });
		if (res.ok) await invalidateAll();
		else error = true;
	}
</script>

<svelte:head><title>{t('templates.title')} · {t('app.name')}</title></svelte:head>

<main class="max-w-4xl space-y-8 p-6">
	<h1 class="text-2xl font-semibold">{t('templates.title')}</h1>
	{#if error}
		<p role="alert" class="text-red-700">{t('common.error')}</p>
	{/if}

	{#each [{ id: 'builtin', title: t('templates.builtin'), list: builtin }, { id: 'mine', title: t('templates.mine'), list: mine }] as group (group.id)}
		<section aria-labelledby={`tpl-${group.id}`}>
			<h2 id={`tpl-${group.id}`} class="text-lg font-semibold">{group.title}</h2>
			{#if group.list.length === 0}
				<p class="text-slate-700">{t('templates.empty')}</p>
			{:else}
				<ul class="mt-2 space-y-2" data-testid={`templates-${group.id}`}>
					{#each group.list as tpl (tpl.id)}
						<li
							class="flex flex-wrap items-start justify-between gap-2 rounded border bg-white p-3"
						>
							<div class="min-w-0">
								<p class="font-medium" data-testid="template-name">{tpl.name}</p>
								{#if tpl.description}<p class="text-sm text-slate-700">{tpl.description}</p>{/if}
								<p class="text-sm text-slate-700">
									{t('templates.criteria', { count: tpl.criteria.length })}: {tpl.criteria.join(
										', '
									)}
								</p>
							</div>
							<div class="flex gap-2">
								<a
									class="rounded border bg-white px-2 py-1"
									href={`/?template=${encodeURIComponent(tpl.id)}`}
									aria-label={t('templates.use', { name: tpl.name })}
								>
									{t('home.new.create')}
								</a>
								{#if !tpl.builtin}
									<button
										class="rounded border border-red-700 px-2 py-1 text-red-800"
										aria-label={t('templates.delete', { name: tpl.name })}
										onclick={() => {
											toDelete = { id: tpl.id, name: tpl.name };
											confirmOpen = true;
										}}
									>
										{t('common.delete')}
									</button>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}
</main>

<ConfirmDialog
	bind:open={confirmOpen}
	title={t('templates.delete.title')}
	message={t('templates.delete.message', { name: toDelete?.name ?? '' })}
	onconfirm={remove}
/>
