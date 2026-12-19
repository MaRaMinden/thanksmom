<script lang="ts">
	import { t } from '$lib/i18n';
	import { fmtScore } from '$lib/format';

	let {
		rows
	}: {
		rows: { name: string; score: number; min: number; max: number }[];
	} = $props();

	const rowH = 34;
	const labelW = 150;
	const barW = 320;
	const axisH = 22;
	const height = $derived(rows.length * rowH + axisH + 4);
	const x = (v: number) => labelW + (Math.max(0, Math.min(100, v)) / 100) * barW;
	const label = $derived(
		rows
			.map((r) => `${r.name}: ${fmtScore(r.score)} (${fmtScore(r.min)}–${fmtScore(r.max)})`)
			.join('; ')
	);
</script>

<svg
	role="img"
	aria-label={`${t('results.chart.scoresLabel')}. ${label}`}
	viewBox={`0 0 ${labelW + barW + 70} ${height}`}
	class="w-full max-w-2xl"
	data-testid="score-chart"
>
	<title>{t('results.chart.scoresLabel')}</title>
	{#each [0, 25, 50, 75, 100] as tick (tick)}
		<line x1={x(tick)} x2={x(tick)} y1="0" y2={rows.length * rowH} stroke="#e2e8f0" />
		<text
			x={x(tick)}
			y={rows.length * rowH + 14}
			text-anchor="middle"
			font-size="11"
			fill="#475569"
		>
			{tick}
		</text>
	{/each}
	{#each rows as r, i (i)}
		<g transform={`translate(0 ${i * rowH})`}>
			<text x={labelW - 6} y="21" text-anchor="end" font-size="12" fill="#334155">
				{r.name.length > 22 ? r.name.slice(0, 21) + '…' : r.name}
			</text>
			<rect
				x={labelW}
				y="8"
				width={x(r.score) - labelW}
				height="18"
				fill="var(--color-accent-600)"
				rx="4"
			/>
			<!-- range whisker: min–max -->
			<line x1={x(r.min)} x2={x(r.max)} y1="17" y2="17" stroke="#0f172a" stroke-width="1.5" />
			<line x1={x(r.min)} x2={x(r.min)} y1="11" y2="23" stroke="#0f172a" stroke-width="1.5" />
			<line x1={x(r.max)} x2={x(r.max)} y1="11" y2="23" stroke="#0f172a" stroke-width="1.5" />
			<text x={labelW + barW + 6} y="21" font-size="12" fill="#334155">{fmtScore(r.score)}</text>
		</g>
	{/each}
</svg>
