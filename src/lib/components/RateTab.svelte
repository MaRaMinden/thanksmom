<script lang="ts">
	import { t } from '$lib/i18n';
	import type { Workspace } from '$lib/client/workspace.svelte';
	import RatingCell from './RatingCell.svelte';
	import RatingPanel from './RatingPanel.svelte';
	import CriterionDescription from './CriterionDescription.svelte';
	import { SvelteSet } from 'svelte/reactivity';

	let { ws }: { ws: Workspace } = $props();
	const doc = $derived(ws.doc);
	let sel = $state<{ o: string; c: string } | null>(null);

	// Forget a selection whose option or criterion was deleted.
	const selection = $derived.by(() => {
		if (!sel) return null;
		const option = doc.options.find((o) => o.id === sel!.o);
		const criterion = doc.criteria.find((c) => c.id === sel!.c);
		return option && criterion ? { option, criterion } : null;
	});
	const infoOpen = new SvelteSet<string>();
	const toggleInfo = (id: string) => (infoOpen.has(id) ? infoOpen.delete(id) : infoOpen.add(id));
	const total = $derived(doc.options.length * doc.criteria.length);
</script>

{#if total === 0}
	<p class="text-slate-700">{t('rate.empty')}</p>
	<p class="mt-1 text-sm text-slate-700">{t('rate.empty.hint')}</p>
{:else}
	<div class="space-y-4">
		<p class="font-medium" data-testid="rating-count">
			{t('rate.count', { k: ws.ratingCount, n: total })}
		</p>
		<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
			<div class="overflow-x-auto">
				<table
					class="border-separate border-spacing-1"
					aria-label={t('rate.grid')}
					data-testid="rating-grid"
				>
					<thead>
						<tr>
							<th scope="col" class="p-1 text-left text-sm">{t('rate.option')}</th>
							{#each doc.criteria as c (c.id)}
								<th
									scope="col"
									class="min-w-28 max-w-56 p-1 text-left align-top text-sm font-medium"
								>
									<span>{c.name}</span>
									{#if c.description.trim()}
										<button
											type="button"
											class="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-400 text-xs font-semibold text-slate-800"
											aria-label={t('desc.info', { name: c.name })}
											aria-expanded={infoOpen.has(c.id)}
											aria-controls={`col-desc-${c.id}`}
											onclick={() => toggleInfo(c.id)}
										>
											i
										</button>
										{#if infoOpen.has(c.id)}
											<div id={`col-desc-${c.id}`} class="mt-1 font-normal">
												<CriterionDescription text={c.description} />
											</div>
										{/if}
									{/if}
								</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each doc.options as o, oi (o.id)}
							<tr>
								<th scope="row" class="p-1 text-left text-sm font-medium">{o.name}</th>
								{#each doc.criteria as c, ci (c.id)}
									{const r = $derived(ws.rating(o.id, c.id))}
									<td class="p-0 align-top">
										<RatingCell
											ratings={r ? [r] : []}
											criterion={c}
											optionName={o.name}
											selected={sel?.o === o.id && sel?.c === c.id}
											onopen={() => (sel = { o: o.id, c: c.id })}
											testid={`cell-${oi}-${ci}`}
										/>
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			{#if selection}
				{#key `${selection.option.id}:${selection.criterion.id}`}
					<RatingPanel
						{ws}
						option={selection.option}
						criterion={selection.criterion}
						onclose={() => (sel = null)}
					/>
				{/key}
			{/if}
		</div>
	</div>
{/if}
