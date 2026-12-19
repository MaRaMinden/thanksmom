<script lang="ts">
	import { t } from '$lib/i18n';
	import ScoreChart from '$lib/components/ScoreChart.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>{data.title} · {t('app.name')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-4xl p-4 md:p-8" data-testid="shared-report">
	<p class="text-sm text-slate-700">{t('share.readOnly')}</p>
	<article class="report">
		{@html data.html}
	</article>
	{#if data.rows.length > 0}
		<section aria-labelledby="share-chart" class="mt-6">
			<h2 id="share-chart" class="text-lg font-semibold">{t('share.chart')}</h2>
			<ScoreChart rows={data.rows} />
		</section>
	{/if}
</main>
