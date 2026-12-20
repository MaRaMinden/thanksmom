<script lang="ts">
	import { t } from '$lib/i18n';
	import type { Workspace } from '$lib/client/workspace.svelte';
	import { compute, toModel } from '$lib/engine';
	import { criterionLabel, isGrouped } from '$lib/groups';
	import { chartRows, fmtNum, fmtPct, fmtRange, fmtScore, fmtWin, noticeText } from '$lib/format';
	import type { DecisionDoc, RatingsDoc } from '$lib/schema';
	import ScoreChart from './ScoreChart.svelte';
	import ContributionChart from './ContributionChart.svelte';
	import ConfirmDialog from './ConfirmDialog.svelte';

	let { ws }: { ws: Workspace } = $props();

	const doc = $derived(ws.doc);
	const snap = $derived({
		doc: $state.snapshot(ws.doc) as DecisionDoc,
		ratings: $state.snapshot(ws.ratings.doc) as RatingsDoc
	});

	// What-if: raw weights (0–100) per criterion; null = use the stored weights. Never persisted.
	let whatIf = $state<number[] | null>(null);
	let applyOpen = $state(false);

	const stored = $derived(compute(toModel(snap.doc, snap.ratings)));
	const result = $derived(
		whatIf && whatIf.length === doc.criteria.length
			? compute(toModel(snap.doc, snap.ratings, { weightOverride: $state.snapshot(whatIf) }))
			: stored
	);
	const active = $derived(whatIf !== null && whatIf.length === doc.criteria.length);

	/** Raw slider values: direct weights, or the AHP-derived weights scaled to 0–100. */
	const storedRaw = $derived(
		doc.weightingMode === 'direct' && !isGrouped(doc)
			? doc.criteria.map((c) => c.directWeight)
			: stored.weights.map((w) => w * 100)
	);
	const raw = $derived(active ? whatIf! : storedRaw);
	const rawSum = $derived(raw.reduce((a, b) => a + b, 0));

	function setRaw(i: number, v: number) {
		const next = [...raw];
		next[i] = v;
		whatIf = next;
	}
	function apply() {
		if (!whatIf) return;
		doc.weightingMode = 'direct';
		if (isGrouped(doc)) {
			// Keep the effective weights: group weight = its share, criteria weights = their shares.
			const total = whatIf.reduce((a, b) => a + Math.max(0, b), 0);
			doc.criteria.forEach((c, i) => (c.directWeight = (100 * Math.max(0, whatIf![i])) / total));
			for (const g of doc.groups)
				g.directWeight = doc.criteria.reduce(
					(sum, c) => (c.groupId === g.id ? sum + c.directWeight : sum),
					0
				);
		} else
			doc.criteria.forEach((c, i) => (c.directWeight = Math.min(100, Math.max(0, whatIf![i]))));
		ws.touch();
		whatIf = null;
	}
	function newSeed() {
		doc.mcSeed = crypto.getRandomValues(new Uint32Array(1))[0];
		ws.touch();
	}

	const names = $derived(new Map(doc.options.map((o) => [o.id, o.name])));
	const critNames = $derived(doc.criteria.map((c) => criterionLabel(doc, c)));
	const name = (id: string) => names.get(id) ?? '';
	const rows = $derived(chartRows(names, result));
	const byId = $derived(new Map(result.options.map((o) => [o.optionId, o])));
	const ranked = $derived(result.ranking.map((id) => byId.get(id)!));
	const excluded = $derived(result.options.filter((o) => o.status === 'excluded'));
	const atRisk = $derived(result.options.filter((o) => o.status === 'ranked' && o.atRisk.length));
	const incomplete = $derived(result.options.filter((o) => o.status === 'incomplete'));
	const critName = (id: string) => {
		const c = doc.criteria.find((x) => x.id === id);
		return c ? criterionLabel(doc, c) : '';
	};
</script>

{#if doc.options.length === 0 || doc.criteria.length === 0}
	<p class="text-slate-700">{t('results.empty')}</p>
{:else}
	<div class="space-y-8" data-testid="results">
		{#if active}
			<p role="status" class="notice" data-testid="whatif-banner">
				{t('results.whatIfActive')}
			</p>
		{/if}
		{#if result.error === 'NO_WEIGHTS'}
			<p role="alert" class="notice">
				{t('results.error.noWeights')}
			</p>
		{:else if result.error === 'AHP_RANGE'}
			<p role="alert" class="notice">
				{t('results.error.ahpRange')}
			</p>
		{/if}

		<section aria-labelledby="res-notices" data-testid="notices">
			<h2 id="res-notices" class="text-lg font-semibold">{t('results.notices')}</h2>
			{#if result.notices.length === 0}
				<p class="text-slate-700">{t('results.notices.none')}</p>
			{:else}
				<ul class="list-disc space-y-1 pl-5">
					{#each result.notices as n, i (i)}
						<li>{noticeText(n, name)}</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section aria-labelledby="res-rank">
			<h2 id="res-rank" class="text-lg font-semibold">{t('results.ranking')}</h2>
			{#if ranked.length === 0}
				<p class="text-slate-700">{t('results.ranking.none')}</p>
			{:else}
				<div class="overflow-x-auto">
					<table class="mt-2 min-w-80 border-collapse" data-testid="ranking">
						<thead>
							<tr class="border-b text-left text-sm">
								<th scope="col" class="p-2">{t('results.col.rank')}</th>
								<th scope="col" class="p-2">{t('results.col.option')}</th>
								<th scope="col" class="p-2">{t('results.col.score')}</th>
								<th scope="col" class="p-2">{t('results.col.range')}</th>
								<th scope="col" class="p-2">{t('results.col.win')}</th>
							</tr>
						</thead>
						<tbody>
							{#each ranked as o (o.optionId)}
								<tr class="border-b" data-testid="ranking-row">
									<td class="p-2">{o.rank}</td>
									<th scope="row" class="p-2 text-left font-medium">{name(o.optionId)}</th>
									<td class="p-2">{fmtScore(o.score!)}</td>
									<td class="p-2">{fmtRange(o.scoreMin!, o.scoreMax!)}</td>
									<td class="p-2">{fmtWin(o.winProbability!)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				<p class="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-700">
					<span data-testid="seed">{t('results.seed', { seed: doc.mcSeed })}</span>
					<button
						class="btn btn-secondary btn-sm disabled:opacity-50"
						disabled={ws.readOnly}
						onclick={newSeed}
					>
						{t('results.seed.rerun')}
					</button>
				</p>
			{/if}
		</section>

		{#if rows.length > 0}
			<section aria-labelledby="res-chart">
				<h2 id="res-chart" class="text-lg font-semibold">{t('results.chart.scores')}</h2>
				<ScoreChart {rows} />
			</section>
			<section aria-labelledby="res-contrib">
				<h2 id="res-contrib" class="text-lg font-semibold">{t('results.chart.contrib')}</h2>
				<ContributionChart {rows} criteria={critNames} />
			</section>
		{/if}

		<section aria-labelledby="res-excl" class="space-y-3">
			<div data-testid="excluded">
				<h2 id="res-excl" class="text-lg font-semibold">{t('results.excluded')}</h2>
				{#if excluded.length === 0}
					<p class="text-slate-700">{t('results.excluded.none')}</p>
				{:else}
					<ul class="list-disc pl-5">
						{#each excluded as o (o.optionId)}
							<li>
								<strong>{name(o.optionId)}</strong>:
								{o.excludedReasons
									.map((r) =>
										t('results.excluded.reason', {
											criterion: r.criterionName,
											value: fmtNum(r.value),
											threshold: fmtNum(r.threshold)
										})
									)
									.join('; ')}
							</li>
						{/each}
					</ul>
				{/if}
			</div>
			<div data-testid="at-risk">
				<h3 class="font-semibold">{t('results.atRisk')}</h3>
				{#if atRisk.length === 0}
					<p class="text-slate-700">{t('results.atRisk.none')}</p>
				{:else}
					<ul class="list-disc pl-5">
						{#each atRisk as o (o.optionId)}
							<li>
								{t('results.atRisk.item', {
									option: name(o.optionId),
									criteria: o.atRisk.map((r) => r.criterionName).join(', ')
								})}
							</li>
						{/each}
					</ul>
				{/if}
			</div>
			<div data-testid="incomplete">
				<h3 class="font-semibold">{t('results.incomplete')}</h3>
				{#if incomplete.length === 0}
					<p class="text-slate-700">{t('results.incomplete.none')}</p>
				{:else}
					<ul class="list-disc pl-5">
						{#each incomplete as o (o.optionId)}
							<li>
								{t('results.incomplete.item', {
									option: name(o.optionId),
									missing: o.missing.map((m) => m.criterionName).join(', '),
									score: o.partialScore === null ? '–' : fmtScore(o.partialScore)
								})}
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</section>

		<section aria-labelledby="res-sens">
			<h2 id="res-sens" class="text-lg font-semibold">{t('results.sensitivity')}</h2>
			{#if result.stability.length === 0}
				<p class="text-slate-700">{t('results.sensitivity.none')}</p>
			{:else}
				<div class="overflow-x-auto">
					<table class="mt-2 border-collapse" data-testid="stability">
						<thead>
							<tr class="border-b text-left text-sm">
								<th scope="col" class="p-2">{t('results.col.criterion')}</th>
								<th scope="col" class="p-2">{t('results.col.weight')}</th>
								<th scope="col" class="p-2">{t('results.col.interval')}</th>
								<th scope="col" class="p-2">{t('results.col.flag')}</th>
							</tr>
						</thead>
						<tbody>
							{#each result.stability as s (s.criterionId)}
								<tr class="border-b" data-testid="stability-row">
									<th scope="row" class="p-2 text-left font-medium">{critName(s.criterionId)}</th>
									<td class="p-2">{fmtPct(s.current)} %</td>
									<td class="p-2">{fmtPct(s.lo)} % – {fmtPct(s.hi)} %</td>
									<td class="p-2">
										{#if s.sensitive}
											<span class="rounded bg-amber-100 px-1.5 text-amber-900">
												{t('results.sensitive')}
											</span>
										{:else}
											{t('results.notSensitive')}
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</section>

		<section aria-labelledby="res-whatif" class="card" data-testid="whatif">
			<h2 id="res-whatif" class="text-lg font-semibold">{t('whatif.title')}</h2>
			<p class="text-sm text-slate-700">{t('whatif.hint')}</p>
			<ul class="mt-3 space-y-2">
				{#each doc.criteria as c, i (c.id)}
					<li class="grid items-center gap-2 sm:grid-cols-[12rem_1fr_8rem]">
						<label for={`whatif-slider-${i}`} class="text-sm font-medium">
							<span class="sr-only">{t('whatif.slider', { name: criterionLabel(doc, c) })}</span>
							<span aria-hidden="true">{criterionLabel(doc, c)}</span>
						</label>
						<input
							id={`whatif-slider-${i}`}
							type="range"
							min="0"
							max="100"
							step="any"
							value={raw[i]}
							data-testid={`whatif-slider-${i}`}
							oninput={(e) => setRaw(i, Number(e.currentTarget.value))}
						/>
						<span class="text-sm" data-testid={`whatif-pct-${i}`}>
							{t('whatif.normalised', { value: rawSum > 0 ? fmtPct(raw[i] / rawSum) : '0.0' })}
						</span>
					</li>
				{/each}
			</ul>
			<div class="mt-3 flex flex-wrap gap-2">
				<button class="btn btn-secondary" disabled={!active} onclick={() => (whatIf = null)}>
					{t('whatif.reset')}
				</button>
				<button
					class="btn btn-primary"
					disabled={!active || ws.readOnly || rawSum <= 0}
					onclick={() => (applyOpen = true)}
				>
					{t('whatif.apply')}
				</button>
			</div>
		</section>
	</div>
	<ConfirmDialog
		bind:open={applyOpen}
		title={t('whatif.apply.title')}
		message={t('whatif.apply.message')}
		confirmLabel={t('whatif.apply.confirm')}
		onconfirm={apply}
	/>
{/if}
