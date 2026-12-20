<script lang="ts">
	import { t } from '$lib/i18n';
	import type { Criterion } from '$lib/schema';
	import { isGrouped, criteriaOf } from '$lib/groups';
	import type { Workspace } from '$lib/client/workspace.svelte';

	let { ws }: { ws: Workspace } = $props();
	const doc = $derived(ws.doc);

	const grouped = $derived(isGrouped(doc));
	let newCriterion = $state('');
	let newCriterionGroup = $state('');
	let newGroup = $state('');
	let openIds = $state<string[]>([]);
	function setOpen(id: string, open: boolean) {
		const has = openIds.includes(id);
		if (open && !has) openIds.push(id);
		else if (!open && has) openIds.splice(openIds.indexOf(id), 1);
	}

	function addCriterion() {
		const name = newCriterion.trim();
		if (!name) return;
		openIds.push(
			ws.addCriterion(name, grouped ? newCriterionGroup || doc.groups[0].id : undefined)
		);
		newCriterion = '';
	}

	function addGroup() {
		const name = newGroup.trim() || t('setup.group.defaultName', { n: doc.groups.length + 1 });
		ws.addGroup(name);
		newGroup = '';
	}

	/** Number input handler: empty or non-numeric ⇒ NaN-free null so zod rejects it visibly. */
	const num = (e: Event) => {
		const v = (e.currentTarget as HTMLInputElement).value;
		return v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v);
	};
</script>

{#snippet criterionItem(c: Criterion, i: number)}
	<li class="card" data-testid="criterion-item">
		<div class="flex flex-wrap items-end gap-2">
			<label class="min-w-48 flex-1">
				<span class="block text-sm">{t('setup.criterion.name')}</span>
				<input
					class="input"
					bind:value={c.name}
					aria-invalid={c.name.trim() === ''}
					oninput={() => ws.touch()}
				/>
			</label>
			{#if grouped}
				<label class="min-w-32">
					<span class="block text-sm">{t('setup.criterion.group')}</span>
					<select
						class="input"
						value={c.groupId}
						onchange={(e) => ws.setGroup(c, e.currentTarget.value)}
					>
						{#each doc.groups as g (g.id)}
							<option value={g.id}>{g.name}</option>
						{/each}
					</select>
				</label>
			{/if}
			<button
				class="btn btn-secondary btn-sm"
				disabled={i === 0}
				aria-label={`${t('common.moveUp')}: ${c.name}`}
				onclick={() => ws.move('criteria', i, -1)}
			>
				↑
			</button>
			<button
				class="btn btn-secondary btn-sm"
				disabled={i === doc.criteria.length - 1}
				aria-label={`${t('common.moveDown')}: ${c.name}`}
				onclick={() => ws.move('criteria', i, 1)}
			>
				↓
			</button>
			<button
				class="btn btn-danger"
				aria-label={`${t('common.delete')}: ${c.name}`}
				onclick={() => ws.removeCriterion(c.id)}
			>
				{t('common.delete')}
			</button>
		</div>
		{#if c.name.trim() === ''}
			<p role="alert" class="text-sm text-red-700">{t('setup.err.name')}</p>
		{/if}
		<details
			class="mt-2"
			{@attach (el) => {
				if (openIds.includes(c.id)) el.open = true;
			}}
			ontoggle={(e) => setOpen(c.id, e.currentTarget.open)}
		>
			<summary class="cursor-pointer text-sm">
				{t('setup.edit')}<span class="sr-only">: {c.name}</span>
			</summary>
			<div class="mt-2 grid gap-3 sm:grid-cols-2">
				<label class="block sm:col-span-2">
					<span class="block text-sm">{t('setup.criterion.description')}</span>
					<textarea class="input" rows="2" bind:value={c.description} oninput={() => ws.touch()}
					></textarea>
				</label>
				<label class="block">
					<span class="block text-sm">{t('setup.criterion.kind')}</span>
					<select
						class="input"
						value={c.kind}
						onchange={(e) => ws.setKind(c, e.currentTarget.value as 'scale' | 'raw')}
					>
						<option value="scale">{t('setup.criterion.kind.scale')}</option>
						<option value="raw">{t('setup.criterion.kind.raw')}</option>
					</select>
				</label>
				<label class="block">
					<span class="block text-sm">{t('setup.criterion.unit')}</span>
					<input
						class="input"
						value={c.unit ?? ''}
						oninput={(e) => {
							c.unit = e.currentTarget.value.trim() === '' ? null : e.currentTarget.value;
							ws.touch();
						}}
					/>
				</label>
				<label class="block">
					<span class="block text-sm">{t('setup.criterion.worst')}</span>
					<input
						class="input"
						type="number"
						step="any"
						value={c.worst}
						aria-invalid={c.worst === c.best}
						oninput={(e) => {
							c.worst = num(e) as number;
							ws.touch();
						}}
					/>
				</label>
				<label class="block">
					<span class="block text-sm">{t('setup.criterion.best')}</span>
					<input
						class="input"
						type="number"
						step="any"
						value={c.best}
						aria-invalid={c.worst === c.best}
						oninput={(e) => {
							c.best = num(e) as number;
							ws.touch();
						}}
					/>
				</label>
				<p class="text-sm text-slate-700 sm:col-span-2" data-testid="direction-hint">
					{c.best < c.worst ? t('setup.criterion.lower') : t('setup.criterion.higher')}
				</p>
				{#if c.worst === c.best}
					<p role="alert" class="text-sm text-red-700 sm:col-span-2">
						{t('setup.err.range')}
					</p>
				{/if}
				{#if c.kind === 'scale'}
					<label class="block">
						<span class="block text-sm">{t('setup.criterion.step')}</span>
						<input
							class="input"
							type="number"
							step="any"
							min="0"
							value={c.step ?? ''}
							aria-invalid={c.step !== null && !(c.step > 0)}
							oninput={(e) => {
								c.step = num(e);
								ws.touch();
							}}
						/>
					</label>
				{/if}
				<div class="sm:col-span-2">
					<label class="flex items-center gap-2 text-sm">
						<input
							type="checkbox"
							checked={c.mustHaveThreshold !== null}
							onchange={(e) => {
								c.mustHaveThreshold = e.currentTarget.checked ? c.worst : null;
								ws.touch();
							}}
						/>
						{t('setup.criterion.mustHave')}
					</label>
					{#if c.mustHaveThreshold !== null}
						<label class="mt-2 block max-w-xs">
							<span class="block text-sm">{t('setup.criterion.threshold')}</span>
							<input
								class="input"
								type="number"
								step="any"
								value={c.mustHaveThreshold}
								aria-describedby={`th-${c.id}`}
								oninput={(e) => {
									c.mustHaveThreshold = num(e);
									ws.touch();
								}}
							/>
						</label>
						<p id={`th-${c.id}`} class="text-sm text-slate-700">
							{t('setup.criterion.thresholdHint')}
						</p>
					{/if}
				</div>
			</div>
		</details>
	</li>
{/snippet}

<div class="space-y-8">
	<section class="grid gap-3">
		<label class="block">
			<span class="block text-sm font-medium">{t('setup.title')}</span>
			<input
				class="input"
				bind:value={doc.title}
				aria-invalid={doc.title.trim() === ''}
				oninput={() => ws.touch()}
				data-testid="decision-title"
			/>
		</label>
		{#if doc.title.trim() === ''}
			<p role="alert" class="text-sm text-red-700">{t('setup.err.name')}</p>
		{/if}
		<label class="block">
			<span class="block text-sm font-medium">{t('setup.description')}</span>
			<textarea class="input" rows="3" bind:value={doc.description} oninput={() => ws.touch()}
			></textarea>
		</label>
	</section>

	<section aria-labelledby="criteria-h">
		<h2 id="criteria-h" class="text-lg font-semibold">{t('setup.criteria')}</h2>
		{#if doc.criteria.length === 0}
			<p class="mt-1 text-slate-700">{t('setup.criteria.empty')}</p>
		{/if}
		{#if grouped}
			<div class="mt-2 space-y-6" data-testid="criterion-list">
				{#each doc.groups as g, gi (g.id)}
					{const members = $derived(criteriaOf(doc, g.id))}
					<section class="space-y-2" aria-label={g.name} data-testid="group-section">
						<div class="card space-y-2 bg-slate-50">
							<div class="flex flex-wrap items-end gap-2">
								<label class="min-w-48 flex-1">
									<span class="block text-sm">{t('setup.group.name')}</span>
									<input
										class="input"
										bind:value={g.name}
										aria-invalid={g.name.trim() === ''}
										oninput={() => ws.touch()}
										data-testid="group-name"
									/>
								</label>
								<button
									class="btn btn-secondary btn-sm"
									disabled={gi === 0}
									aria-label={`${t('common.moveUp')}: ${g.name}`}
									onclick={() => ws.moveGroup(gi, -1)}
								>
									↑
								</button>
								<button
									class="btn btn-secondary btn-sm"
									disabled={gi === doc.groups.length - 1}
									aria-label={`${t('common.moveDown')}: ${g.name}`}
									onclick={() => ws.moveGroup(gi, 1)}
								>
									↓
								</button>
								<button
									class="btn btn-danger"
									disabled={members.length > 0}
									aria-label={`${t('common.delete')}: ${g.name}`}
									aria-describedby={members.length > 0 ? `grp-del-${g.id}` : undefined}
									onclick={() => ws.removeGroup(g.id)}
								>
									{t('common.delete')}
								</button>
							</div>
							{#if g.name.trim() === ''}
								<p role="alert" class="text-sm text-red-700">{t('setup.err.name')}</p>
							{/if}
							{#if members.length > 0}
								<p id={`grp-del-${g.id}`} class="text-sm text-slate-700">
									{t('setup.group.deleteBlocked')}
								</p>
							{/if}
							<label class="block">
								<span class="block text-sm">{t('setup.group.description')}</span>
								<textarea
									class="input"
									rows="2"
									bind:value={g.description}
									oninput={() => ws.touch()}></textarea>
							</label>
						</div>
						{#if members.length === 0}
							<p class="text-sm text-slate-700">{t('setup.group.empty')}</p>
						{/if}
						<ul class="space-y-2">
							{#each members as c (c.id)}
								{@render criterionItem(c, doc.criteria.indexOf(c))}
							{/each}
						</ul>
					</section>
				{/each}
			</div>
		{:else}
			<ul class="mt-2 space-y-2" data-testid="criterion-list">
				{#each doc.criteria as c, i (c.id)}
					{@render criterionItem(c, i)}
				{/each}
			</ul>
		{/if}
		<form
			class="mt-3 flex items-end gap-2"
			onsubmit={(e) => {
				e.preventDefault();
				addCriterion();
			}}
		>
			<label class="flex-1">
				<span class="block text-sm">{t('setup.criterion.new')}</span>
				<input class="input" bind:value={newCriterion} />
			</label>
			{#if grouped}
				<label>
					<span class="block text-sm">{t('setup.criterion.group')}</span>
					<select
						class="input"
						value={newCriterionGroup || doc.groups[0].id}
						onchange={(e) => (newCriterionGroup = e.currentTarget.value)}
					>
						{#each doc.groups as g (g.id)}
							<option value={g.id}>{g.name}</option>
						{/each}
					</select>
				</label>
			{/if}
			<button class="btn btn-primary">{t('setup.criterion.add')}</button>
		</form>
	</section>

	<section aria-labelledby="groups-h">
		<h2 id="groups-h" class="text-lg font-semibold">{t('setup.groups')}</h2>
		<p class="mt-1 text-sm text-slate-700">{t('setup.groups.hint')}</p>
		<form
			class="mt-3 flex items-end gap-2"
			onsubmit={(e) => {
				e.preventDefault();
				addGroup();
			}}
		>
			<label class="flex-1">
				<span class="block text-sm">{t('setup.group.new')}</span>
				<input class="input" bind:value={newGroup} />
			</label>
			<button class="btn btn-primary">{t('setup.group.add')}</button>
		</form>
	</section>
</div>
