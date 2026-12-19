<script lang="ts">
	import { t } from '$lib/i18n';
	let { data } = $props();
</script>

<main class="p-6">
	<div class="flex items-center justify-between">
		<h1 class="text-2xl font-semibold">{t('app.name')}</h1>
		<form method="POST" action="/logout">
			<button class="rounded border px-3 py-1 text-sm">{t('auth.logout')}</button>
		</form>
	</div>
	<p class="text-slate-700">{t('app.tagline')}</p>
	{#if data.thanksmomns.length === 0}
		<p class="mt-4 text-slate-700">{t('list.empty')}</p>
	{:else}
		<ul class="mt-4 space-y-1" aria-label={t('list.label')}>
			{#each data.thanksmomns as d (d.id)}
				<li>{d.title} <span class="text-sm text-slate-700">({d.status})</span></li>
			{/each}
		</ul>
	{/if}
</main>
