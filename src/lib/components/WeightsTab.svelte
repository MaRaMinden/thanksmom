<script lang="ts">
	import { t, type MessageKey } from '$lib/i18n';
	import type { Workspace } from '$lib/client/workspace.svelte';
	import { AHP_MID, AHP_STEPS, getJudgment, posToValue, valueToPos } from '$lib/ahp';
	import WeightBars from './WeightBars.svelte';
	import CriterionDescription from './CriterionDescription.svelte';

	let { ws }: { ws: Workspace } = $props();
	const doc = $derived(ws.doc);
	const crit = $derived(doc.criteria);
	const ahpOk = $derived(crit.length >= 2 && crit.length <= 10);
	const isAhp = $derived(doc.weightingMode === 'ahp');
	const active = $derived(isAhp ? ws.ahpResult : ws.directResult);
	const nameOf = (id: string) => crit.find((c) => c.id === id)?.name ?? '';

	const pairs = $derived(
		crit.flatMap((a, i) => crit.slice(i + 1).map((b, k) => ({ a, b, key: `${i}-${i + 1 + k}` })))
	);

	function setMode(m: 'direct' | 'ahp') {
		if (doc.weightingMode === m) return;
		doc.weightingMode = m;
		ws.touch();
	}

	/** Word label for a judgment value "a over b". */
	function label(a: string, b: string, v: number): string {
		if (valueToPos(v) === AHP_MID) return t('ahp.equal', { a, b });
		const s = posToValue(valueToPos(v)); // stored 2/4/6/8 show as the nearest slider step
		const level = t(`ahp.level.${Math.round(s >= 1 ? s : 1 / s)}` as MessageKey);
		return valueToPos(v) < AHP_MID
			? t('ahp.aMore', { a, b, level })
			: t('ahp.bMore', { a, b, level });
	}

	const setWeight = (i: number, raw: string) => {
		const n = Number(raw);
		if (raw.trim() === '' || !Number.isFinite(n)) return;
		crit[i].directWeight = Math.min(100, Math.max(0, n));
		ws.touch();
	};
	const items = $derived(crit.map((c, i) => ({ name: c.name, weight: active.weights[i] ?? 0 })));
</script>

<div class="space-y-6">
	{#if crit.length === 0}
		<p class="text-slate-700">{t('weights.empty')}</p>
	{:else}
		<fieldset>
			<legend class="text-sm font-medium">{t('weights.mode')}</legend>
			<div class="mt-1 flex gap-4">
				<label class="flex items-center gap-1">
					<input
						type="radio"
						name="weighting-mode"
						value="direct"
						checked={!isAhp}
						onchange={() => setMode('direct')}
					/>
					{t('weights.mode.direct')}
				</label>
				<label class="flex items-center gap-1">
					<input
						type="radio"
						name="weighting-mode"
						value="ahp"
						checked={isAhp}
						disabled={!ahpOk}
						aria-describedby={ahpOk ? undefined : 'ahp-range'}
						onchange={() => setMode('ahp')}
					/>
					{t('weights.mode.ahp')}
				</label>
			</div>
			{#if !ahpOk}
				<p id="ahp-range" class="mt-1 text-sm text-slate-700">
					{t('weights.mode.ahpRange', { count: crit.length })}
				</p>
			{/if}
		</fieldset>

		{#if active.error === 'NO_WEIGHTS'}
			<p role="alert" class="rounded bg-yellow-100 p-2 text-yellow-900">{t('weights.noWeights')}</p>
		{/if}

		{#if !isAhp}
			<p class="text-sm text-slate-700">{t('weights.direct.hint')}</p>
			<ul class="space-y-3" data-testid="direct-weights">
				{#each crit as c, i (c.id)}
					<li
						class="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[12rem_1fr_6rem_5rem]"
					>
						<div class="min-w-0 sm:col-span-1">
							<span class="font-medium">{c.name}</span>
							<CriterionDescription text={c.description} />
						</div>
						<input
							class="order-3 col-span-2 w-full sm:order-none sm:col-span-1"
							type="range"
							min="0"
							max="100"
							step="1"
							value={c.directWeight}
							aria-label={t('weights.direct.slider', { name: c.name })}
							data-testid={`weight-slider-${i}`}
							oninput={(e) => setWeight(i, e.currentTarget.value)}
						/>
						<label class="flex items-center gap-1 text-sm">
							<span class="sr-only">{t('weights.direct.input', { name: c.name })}</span>
							<input
								class="w-20 btn btn-secondary btn-sm"
								type="number"
								min="0"
								max="100"
								step="any"
								value={c.directWeight}
								aria-label={t('weights.direct.input', { name: c.name })}
								data-testid={`weight-input-${i}`}
								oninput={(e) => setWeight(i, e.currentTarget.value)}
							/>
						</label>
						<output
							class="text-right tabular-nums"
							aria-label={`${t('weights.normalised')}: ${c.name}`}
							data-testid={`weight-pct-${i}`}
						>
							{t('weights.pct', { value: ((active.weights[i] ?? 0) * 100).toFixed(1) })}
						</output>
					</li>
				{/each}
			</ul>
		{:else}
			<section>
				<p class="text-sm text-slate-700">{t('ahp.hint')}</p>
				<p class="mt-1 text-sm font-medium" data-testid="ahp-count">
					{t('ahp.made', {
						k: ws.ahpResult.ahp?.judgmentsMade ?? 0,
						n: (crit.length * (crit.length - 1)) / 2
					})}
				</p>
				<ul class="mt-3 space-y-4" data-testid="ahp-pairs">
					{#each pairs as p (p.key)}
						{const v = $derived(getJudgment(doc.ahpJudgments, p.a.id, p.b.id))}
						{const pos = $derived(v === null ? AHP_MID : valueToPos(v))}
						{const words = $derived(label(p.a.name, p.b.name, v ?? 1))}
						<li class="card">
							<div class="grid grid-cols-2 items-start gap-4 text-sm">
								<div class="min-w-0 break-words">
									<span class="font-medium" aria-hidden="true">{p.a.name}</span>
									<CriterionDescription text={p.a.description} />
								</div>
								<div class="min-w-0 break-words text-right">
									<span class="font-medium" aria-hidden="true">{p.b.name}</span>
									<CriterionDescription text={p.b.description} align="right" />
								</div>
							</div>
							<input
								id={`ahp-${p.key}`}
								class="bipolar-range mt-1 w-full"
								type="range"
								min="0"
								max={AHP_STEPS - 1}
								step="1"
								value={pos}
								aria-label={t('ahp.slider', { a: p.a.name, b: p.b.name })}
								aria-valuetext={words}
								data-testid={`ahp-slider-${p.key}`}
								oninput={(e) =>
									ws.setJudgment(p.a.id, p.b.id, posToValue(Number(e.currentTarget.value)))}
							/>
							<div class="mt-1 flex flex-wrap items-center justify-between gap-2">
								<p class="text-sm" data-testid={`ahp-words-${p.key}`}>{words}</p>
								{#if v !== null}
									<button
										class="btn btn-sm btn-secondary font-normal"
										aria-label={t('ahp.resetFor', { a: p.a.name, b: p.b.name })}
										onclick={() => ws.clearJudgment(p.a.id, p.b.id)}
									>
										{t('ahp.reset')}
									</button>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
				{#if ws.ahpResult.ahp}
					{const info = $derived(ws.ahpResult.ahp)}
					<p class="mt-3 text-sm" data-testid="ahp-cr">
						{t('ahp.cr', { cr: info.cr.toFixed(3) })}
					</p>
					{#if info.warning}
						<div
							role="alert"
							class="mt-2 rounded bg-yellow-100 p-3 text-yellow-900"
							data-testid="ahp-warning"
						>
							<p>{t('ahp.warning')}</p>
							{#if info.mostInconsistent}
								<p class="font-medium">
									{t('ahp.mostInconsistent', {
										a: nameOf(info.mostInconsistent.aId),
										b: nameOf(info.mostInconsistent.bId)
									})}
								</p>
							{/if}
						</div>
					{/if}
				{/if}
			</section>
		{/if}

		<section aria-labelledby="result-h">
			<h2 id="result-h" class="text-lg font-semibold">{t('weights.table')}</h2>
			<WeightBars {items} />
			{#if isAhp}
				<ul class="mt-2 text-sm" data-testid="ahp-weights">
					{#each crit as c, i (c.id)}
						<li>{c.name}: {((active.weights[i] ?? 0) * 100).toFixed(1)} %</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
</div>
