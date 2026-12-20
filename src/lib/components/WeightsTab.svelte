<script lang="ts">
	import { t, type MessageKey } from '$lib/i18n';
	import type { Workspace } from '$lib/client/workspace.svelte';
	import { AHP_MID, AHP_STEPS, getJudgment, posToValue, valueToPos } from '$lib/ahp';
	import WeightBars from './WeightBars.svelte';
	import CriterionDescription from './CriterionDescription.svelte';
	import type { AhpInfo } from '$lib/engine';
	import { activeGroups, ahpBlocker, criteriaOf, criterionLabel, isGrouped } from '$lib/groups';

	let { ws }: { ws: Workspace } = $props();
	const doc = $derived(ws.doc);
	const crit = $derived(doc.criteria);
	const blocker = $derived(ahpBlocker(doc));
	const ahpOk = $derived(blocker === null);
	const grouped = $derived(isGrouped(doc));
	const groups = $derived(activeGroups(doc));
	const isAhp = $derived(doc.weightingMode === 'ahp');
	const active = $derived(isAhp ? ws.ahpResult : ws.directResult);
	const nameOf = (id: string) =>
		crit.find((c) => c.id === id)?.name ?? doc.groups.find((g) => g.id === id)?.name ?? '';

	type El = { id: string; name: string; description: string };
	const pairsOf = (els: El[], scope: string) =>
		els.flatMap((a, i) =>
			els.slice(i + 1).map((b, k) => ({ a, b, key: `${scope}${i}-${i + 1 + k}` }))
		);
	/** Per-matrix diagnostics; the groups matrix has groupId null. */
	const infoOf = (groupId: string | null): AhpInfo | undefined =>
		ws.ahpResult.matrices.find((m) => m.groupId === groupId)?.info;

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
	const setGroupWeight = (gid: string, raw: string) => {
		const n = Number(raw);
		const g = doc.groups.find((x) => x.id === gid);
		if (!g || raw.trim() === '' || !Number.isFinite(n)) return;
		g.directWeight = Math.min(100, Math.max(0, n));
		ws.touch();
	};
	const items = $derived(
		crit.map((c, i) => ({ name: criterionLabel(doc, c), weight: active.weights[i] ?? 0 }))
	);
	const groupItems = $derived(
		doc.groups.map((g, i) => ({ name: g.name, weight: active.groupWeights[i] ?? 0 }))
	);
</script>

{#snippet directRow(o: {
	name: string;
	description: string;
	value: number;
	pct: number;
	tid: string;
	set: (raw: string) => void;
	sliderLabel: string;
	inputLabel: string;
})}
	<li
		class="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[12rem_1fr_6rem_5rem]"
	>
		<div class="min-w-0 sm:col-span-1">
			<span class="font-medium">{o.name}</span>
			<CriterionDescription text={o.description} />
		</div>
		<input
			class="order-3 col-span-2 w-full sm:order-none sm:col-span-1"
			type="range"
			min="0"
			max="100"
			step="1"
			value={o.value}
			aria-label={o.sliderLabel}
			data-testid={`${o.tid.split(':')[0]}-slider-${o.tid.split(':')[1]}`}
			oninput={(e) => o.set(e.currentTarget.value)}
		/>
		<label class="flex items-center gap-1 text-sm">
			<span class="sr-only">{o.inputLabel}</span>
			<input
				class="w-20 btn btn-secondary btn-sm"
				type="number"
				min="0"
				max="100"
				step="any"
				value={o.value}
				aria-label={o.inputLabel}
				data-testid={`${o.tid.split(':')[0]}-input-${o.tid.split(':')[1]}`}
				oninput={(e) => o.set(e.currentTarget.value)}
			/>
		</label>
		<output
			class="text-right tabular-nums"
			aria-label={`${t('weights.normalised')}: ${o.name}`}
			data-testid={`${o.tid.split(':')[0]}-pct-${o.tid.split(':')[1]}`}
		>
			{t('weights.pct', { value: (o.pct * 100).toFixed(1) })}
		</output>
	</li>
{/snippet}

{#snippet matrix(els: El[], scope: string, info: AhpInfo | undefined, title: string | null)}
	<div data-testid={scope === '' ? undefined : `ahp-matrix-${scope}`}>
		{#if title}<h3 class="mt-4 font-semibold">{title}</h3>{/if}
		<p class="mt-1 text-sm font-medium" data-testid={`ahp-count${scope === '' ? '' : `-${scope}`}`}>
			{t('ahp.made', {
				k: info?.judgmentsMade ?? 0,
				n: (els.length * (els.length - 1)) / 2
			})}
		</p>
		<ul class="mt-3 space-y-4" data-testid={`ahp-pairs${scope === '' ? '' : `-${scope}`}`}>
			{#each pairsOf(els, scope === '' ? '' : `${scope}-`) as p (p.key)}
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
		{#if info}
			<p class="mt-3 text-sm" data-testid={`ahp-cr${scope === '' ? '' : `-${scope}`}`}>
				{title
					? t('ahp.crFor', { name: title, cr: info.cr.toFixed(3) })
					: t('ahp.cr', { cr: info.cr.toFixed(3) })}
			</p>
			{#if info.warning}
				<div
					role="alert"
					class="mt-2 rounded bg-yellow-100 p-3 text-yellow-900"
					data-testid={`ahp-warning${scope === '' ? '' : `-${scope}`}`}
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
	</div>
{/snippet}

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
			{#if blocker}
				<p id="ahp-range" class="mt-1 text-sm text-slate-700">
					{#if blocker.kind === 'criteria'}
						{t('weights.mode.ahpRange', { count: blocker.count })}
					{:else if blocker.kind === 'groups'}
						{t('weights.mode.ahpRangeGroups', { count: blocker.count })}
					{:else}
						{t('weights.mode.ahpRangeInGroup', { name: blocker.name, count: blocker.count })}
					{/if}
				</p>
			{/if}
		</fieldset>

		{#if active.error === 'NO_WEIGHTS'}
			<p role="alert" class="rounded bg-yellow-100 p-2 text-yellow-900">{t('weights.noWeights')}</p>
		{/if}

		{#if !isAhp}
			<p class="text-sm text-slate-700">{t('weights.direct.hint')}</p>
			{#if grouped}
				<section aria-labelledby="grp-w-h">
					<h2 id="grp-w-h" class="text-lg font-semibold">{t('weights.groups')}</h2>
					<ul class="mt-2 space-y-3" data-testid="direct-group-weights">
						{#each doc.groups as g, gi (g.id)}
							{@render directRow({
								name: g.name,
								description: g.description,
								value: g.directWeight,
								pct: active.groupWeights[gi] ?? 0,
								tid: `group-weight:${gi}`,
								set: (raw) => setGroupWeight(g.id, raw),
								sliderLabel: t('weights.direct.slider', { name: g.name }),
								inputLabel: t('weights.direct.input', { name: g.name })
							})}
						{/each}
					</ul>
				</section>
				{#each doc.groups as g (g.id)}
					<section aria-label={t('weights.group.criteria', { name: g.name })}>
						<h2 class="text-lg font-semibold">{t('weights.group.criteria', { name: g.name })}</h2>
						<ul class="mt-2 space-y-3" data-testid="direct-weights">
							{#each criteriaOf(doc, g.id) as c (c.id)}
								{const i = $derived(crit.indexOf(c))}
								{@render directRow({
									name: c.name,
									description: c.description,
									value: c.directWeight,
									pct: active.weights[i] ?? 0,
									tid: `weight:${i}`,
									set: (raw) => setWeight(i, raw),
									sliderLabel: t('weights.direct.slider', { name: c.name }),
									inputLabel: t('weights.direct.input', { name: c.name })
								})}
							{/each}
						</ul>
					</section>
				{/each}
			{:else}
				<ul class="space-y-3" data-testid="direct-weights">
					{#each crit as c, i (c.id)}
						{@render directRow({
							name: c.name,
							description: c.description,
							value: c.directWeight,
							pct: active.weights[i] ?? 0,
							tid: `weight:${i}`,
							set: (raw) => setWeight(i, raw),
							sliderLabel: t('weights.direct.slider', { name: c.name }),
							inputLabel: t('weights.direct.input', { name: c.name })
						})}
					{/each}
				</ul>
			{/if}
		{:else}
			<section>
				<p class="text-sm text-slate-700">{t('ahp.hint')}</p>
				{#if grouped && groups.length > 1}
					<h2 class="mt-3 text-lg font-semibold">{t('ahp.groupsMatrix')}</h2>
					{@render matrix(groups, 'groups', infoOf(null), null)}
				{/if}
				{#each groups as g, gi (g.id)}
					{const members = $derived(criteriaOf(doc, g.id))}
					{#if grouped}
						<h2 class="mt-6 text-lg font-semibold">{t('ahp.inGroup', { name: g.name })}</h2>
					{/if}
					{#if members.length === 1}
						<p class="mt-1 text-sm text-slate-700">{t('weights.group.sliderOnly')}</p>
					{:else}
						{@render matrix(members, grouped ? `grp${gi}` : '', infoOf(g.id), null)}
					{/if}
				{/each}
			</section>
		{/if}

		<section aria-labelledby="result-h">
			<h2 id="result-h" class="text-lg font-semibold">{t('weights.table')}</h2>
			{#if grouped}
				<h3 class="mt-2 text-sm font-medium">{t('weights.groups')}</h3>
				<WeightBars items={groupItems} label={t('weights.groups')} />
			{/if}
			<WeightBars {items} />
			{#if isAhp}
				<ul class="mt-2 text-sm" data-testid="ahp-weights">
					{#each crit as c, i (c.id)}
						<li>{criterionLabel(doc, c)}: {((active.weights[i] ?? 0) * 100).toFixed(1)} %</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
</div>
