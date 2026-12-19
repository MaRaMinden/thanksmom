<script lang="ts">
	import { t } from '$lib/i18n';
	import { fmtScore } from '$lib/format';

	let {
		rows,
		criteria
	}: {
		rows: { name: string; contributions: number[] }[];
		criteria: string[];
	} = $props();

	// Colour-blind-friendly categorical palette (Okabe–Ito based).
	const PALETTE = [
		'#0072b2',
		'#e69f00',
		'#009e73',
		'#cc79a7',
		'#56b4e9',
		'#d55e00',
		'#8a8a00',
		'#6b4fa0',
		'#444444',
		'#b2182b'
	];
	const color = (i: number) => PALETTE[i % PALETTE.length];

	const rowH = 34;
	const labelW = 150;
	const barW = 320;
	const axisH = 22;
	const height = $derived(rows.length * rowH + axisH + 4);
	const x = (v: number) => labelW + (Math.max(0, Math.min(100, v)) / 100) * barW;
	const label = $derived(
		rows
			.map(
				(r) =>
					`${r.name}: ` + r.contributions.map((v, i) => `${criteria[i]} ${fmtScore(v)}`).join(', ')
			)
			.join('; ')
	);
</script>

<svg
	role="img"
	aria-label={`${t('results.chart.contribLabel')}. ${label}`}
	viewBox={`0 0 ${labelW + barW + 20} ${height}`}
	class="w-full max-w-2xl"
	data-testid="contribution-chart"
>
	<title>{t('results.chart.contribLabel')}</title>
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
			{#each r.contributions as v, ci (ci)}
				{const start = $derived(r.contributions.slice(0, ci).reduce((a, b) => a + b, 0))}
				<rect
					x={x(start)}
					y="8"
					width={Math.max(0, x(start + v) - x(start))}
					height="18"
					fill={color(ci)}
					stroke="#fff"
					stroke-width="0.5"
				>
					<title>{criteria[ci]}: {fmtScore(v)}</title>
				</rect>
			{/each}
		</g>
	{/each}
</svg>
<ul class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm" data-testid="contribution-legend">
	{#each criteria as name, ci (ci)}
		<li class="flex items-center gap-1">
			<span class="inline-block h-3 w-3 rounded-sm" style={`background:${color(ci)}`}></span>
			{name}
		</li>
	{/each}
</ul>
