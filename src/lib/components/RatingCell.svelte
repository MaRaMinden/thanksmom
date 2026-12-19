<script lang="ts">
	import { t } from '$lib/i18n';
	import { aggregateCell } from '$lib/engine';
	import { checkRatingAgainstCriterion, type Criterion, type Rating } from '$lib/schema';

	/** `ratings` has one entry per rater (v1: at most one) — see SPEC §10. */
	let {
		ratings,
		criterion,
		optionName,
		selected = false,
		onopen,
		testid
	}: {
		ratings: Rating[];
		criterion: Criterion;
		optionName: string;
		selected?: boolean;
		onopen: () => void;
		testid: string;
	} = $props();

	const agg = $derived(aggregateCell(ratings));
	const first = $derived(ratings[0]);
	const outOfRange = $derived(
		first ? checkRatingAgainstCriterion(first, criterion).length > 0 : false
	);
	const fmt = (n: number) => String(Math.round(n * 1e6) / 1e6);
	const dot = { low: 'bg-red-500', medium: 'bg-yellow-500', high: 'bg-green-600' } as const;
</script>

<button
	class={[
		'flex h-full min-h-14 w-full cursor-pointer flex-col items-start justify-center rounded-lg border px-2.5 py-1.5 text-left transition-[background-color,border-color,box-shadow] duration-150 hover:border-accent-500 hover:shadow-sm',
		agg ? 'border-slate-200 bg-white' : 'border-dashed border-slate-300 bg-slate-50 text-slate-600',
		selected && 'ring-2 ring-accent-600',
		outOfRange && 'border-red-600'
	]}
	aria-pressed={selected}
	data-testid={testid}
	data-filled={agg ? 'true' : 'false'}
	onclick={onopen}
>
	<span class="sr-only">
		{t('rate.cell.open', { option: optionName, criterion: criterion.name })}
	</span>
	{#if agg}
		<span class="flex items-center gap-1">
			<span class="font-medium tabular-nums" data-testid="cell-value">{fmt(agg.value)}</span>
			{#if criterion.unit}<span class="text-xs text-slate-700">{criterion.unit}</span>{/if}
			{#if first?.confidence}
				<span
					class={['inline-block h-2.5 w-2.5 rounded-full', dot[first.confidence]]}
					role="img"
					aria-label={t('rate.cell.confidence', { level: first.confidence })}
				></span>
			{/if}
		</span>
		{#if agg.min !== agg.max}
			<span class="text-xs text-slate-700">{fmt(agg.min)}–{fmt(agg.max)}</span>
		{/if}
		<span class="flex gap-2 text-xs text-slate-700">
			{#if first && first.attachmentIds.length > 0}
				<span role="img" aria-label={t('rate.cell.files', { count: first.attachmentIds.length })}>
					📎
				</span>
			{/if}
			{#if first && first.links.length > 0}
				<span role="img" aria-label={t('rate.cell.links', { count: first.links.length })}>🔗</span>
			{/if}
			{#if outOfRange}<span class="text-red-700">{t('rate.cell.outOfRange')}</span>{/if}
		</span>
	{:else}
		<span aria-hidden="true">—</span>
		<span class="sr-only">{t('rate.cell.empty')}</span>
	{/if}
</button>
