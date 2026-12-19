<script lang="ts">
	import { t } from '$lib/i18n';

	let {
		items,
		label = t('weights.chart')
	}: { items: { name: string; weight: number }[]; label?: string } = $props();

	const rowH = 28;
	const labelW = 150;
	const barW = 300;
	const height = $derived(items.length * rowH + 4);
</script>

<svg
	role="img"
	aria-label={label}
	viewBox={`0 0 ${labelW + barW + 60} ${height}`}
	class="w-full max-w-xl"
	data-testid="weight-chart"
>
	<title>{label}</title>
	{#each items as it, i (i)}
		<g transform={`translate(0 ${i * rowH + 2})`}>
			<text x={labelW - 6} y="17" text-anchor="end" font-size="12" fill="#334155">
				{it.name.length > 22 ? it.name.slice(0, 21) + '…' : it.name}
			</text>
			<rect x={labelW} y="4" width={barW} height="16" fill="#e2e8f0" rx="4" />
			<rect
				x={labelW}
				y="4"
				width={Math.max(0, it.weight) * barW}
				height="16"
				fill="var(--color-accent-600)"
				rx="4"
			/>
			<text x={labelW + barW + 6} y="17" font-size="12" fill="#334155">
				{(it.weight * 100).toFixed(1)} %
			</text>
		</g>
	{/each}
</svg>
