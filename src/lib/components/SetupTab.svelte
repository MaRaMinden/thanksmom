<script lang="ts">
	import { t } from '$lib/i18n';
	import type { Workspace } from '$lib/client/workspace.svelte';
	import LinkEditor from './LinkEditor.svelte';

	let { ws }: { ws: Workspace } = $props();
	const doc = $derived(ws.doc);

	let newOption = $state('');
	let newCriterion = $state('');
	let openIds = $state<string[]>([]);
	function setOpen(id: string, open: boolean) {
		const has = openIds.includes(id);
		if (open && !has) openIds.push(id);
		else if (!open && has) openIds.splice(openIds.indexOf(id), 1);
	}

	function addOption() {
		const name = newOption.trim();
		if (!name) return;
		ws.addOption(name);
		newOption = '';
	}
	function addCriterion() {
		const name = newCriterion.trim();
		if (!name) return;
		openIds.push(ws.addCriterion(name));
		newCriterion = '';
	}

	/** Number input handler: empty or non-numeric ⇒ NaN-free null so zod rejects it visibly. */
	const num = (e: Event) => {
		const v = (e.currentTarget as HTMLInputElement).value;
		return v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v);
	};
</script>

<div class="space-y-8">
	<section class="grid gap-3">
		<label class="block">
			<span class="block text-sm font-medium">{t('setup.title')}</span>
			<input
				class="w-full rounded border px-2 py-1"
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
			<textarea
				class="w-full rounded border px-2 py-1"
				rows="3"
				bind:value={doc.description}
				oninput={() => ws.touch()}></textarea>
		</label>
	</section>

	<section aria-labelledby="options-h">
		<h2 id="options-h" class="text-lg font-semibold">{t('setup.options')}</h2>
		{#if doc.options.length === 0}
			<p class="mt-1 text-slate-700">{t('setup.options.empty')}</p>
		{/if}
		<ul class="mt-2 space-y-2" data-testid="option-list">
			{#each doc.options as option, i (option.id)}
				<li class="rounded border bg-white p-3" data-testid="option-item">
					<div class="flex flex-wrap items-end gap-2">
						<label class="min-w-48 flex-1">
							<span class="block text-sm">{t('setup.option.name')}</span>
							<input
								class="w-full rounded border px-2 py-1"
								bind:value={option.name}
								aria-invalid={option.name.trim() === ''}
								oninput={() => ws.touch()}
							/>
						</label>
						<button
							class="rounded border px-2 py-1"
							disabled={i === 0}
							aria-label={`${t('common.moveUp')}: ${option.name}`}
							onclick={() => ws.move('options', i, -1)}
						>
							↑
						</button>
						<button
							class="rounded border px-2 py-1"
							disabled={i === doc.options.length - 1}
							aria-label={`${t('common.moveDown')}: ${option.name}`}
							onclick={() => ws.move('options', i, 1)}
						>
							↓
						</button>
						<button
							class="rounded border border-red-700 px-2 py-1 text-red-700"
							aria-label={`${t('common.delete')}: ${option.name}`}
							onclick={() => ws.removeOption(option.id)}
						>
							{t('common.delete')}
						</button>
					</div>
					{#if option.name.trim() === ''}
						<p role="alert" class="text-sm text-red-700">{t('setup.err.name')}</p>
					{/if}
					<details class="mt-2">
						<summary class="cursor-pointer text-sm">
							{t('setup.edit')}<span class="sr-only">: {option.name}</span>
						</summary>
						<div class="mt-2 space-y-3">
							<label class="block">
								<span class="block text-sm">{t('setup.option.description')}</span>
								<textarea
									class="w-full rounded border px-2 py-1"
									rows="2"
									bind:value={option.description}
									oninput={() => ws.touch()}></textarea>
							</label>
							<fieldset>
								<legend class="text-sm">{t('setup.option.links')}</legend>
								<LinkEditor
									links={option.links}
									onchange={() => ws.touch()}
									testid={`option-links-${i}`}
								/>
							</fieldset>
						</div>
					</details>
				</li>
			{/each}
		</ul>
		<form
			class="mt-3 flex items-end gap-2"
			onsubmit={(e) => {
				e.preventDefault();
				addOption();
			}}
		>
			<label class="flex-1">
				<span class="block text-sm">{t('setup.option.new')}</span>
				<input class="w-full rounded border px-2 py-1" bind:value={newOption} />
			</label>
			<button class="rounded bg-blue-700 px-3 py-1 text-white">{t('setup.option.add')}</button>
		</form>
	</section>

	<section aria-labelledby="criteria-h">
		<h2 id="criteria-h" class="text-lg font-semibold">{t('setup.criteria')}</h2>
		{#if doc.criteria.length === 0}
			<p class="mt-1 text-slate-700">{t('setup.criteria.empty')}</p>
		{/if}
		<ul class="mt-2 space-y-2" data-testid="criterion-list">
			{#each doc.criteria as c, i (c.id)}
				<li class="rounded border bg-white p-3" data-testid="criterion-item">
					<div class="flex flex-wrap items-end gap-2">
						<label class="min-w-48 flex-1">
							<span class="block text-sm">{t('setup.criterion.name')}</span>
							<input
								class="w-full rounded border px-2 py-1"
								bind:value={c.name}
								aria-invalid={c.name.trim() === ''}
								oninput={() => ws.touch()}
							/>
						</label>
						<button
							class="rounded border px-2 py-1"
							disabled={i === 0}
							aria-label={`${t('common.moveUp')}: ${c.name}`}
							onclick={() => ws.move('criteria', i, -1)}
						>
							↑
						</button>
						<button
							class="rounded border px-2 py-1"
							disabled={i === doc.criteria.length - 1}
							aria-label={`${t('common.moveDown')}: ${c.name}`}
							onclick={() => ws.move('criteria', i, 1)}
						>
							↓
						</button>
						<button
							class="rounded border border-red-700 px-2 py-1 text-red-700"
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
						open={openIds.includes(c.id)}
						ontoggle={(e) => setOpen(c.id, e.currentTarget.open)}
					>
						<summary class="cursor-pointer text-sm">
							{t('setup.edit')}<span class="sr-only">: {c.name}</span>
						</summary>
						<div class="mt-2 grid gap-3 sm:grid-cols-2">
							<label class="block sm:col-span-2">
								<span class="block text-sm">{t('setup.criterion.description')}</span>
								<textarea
									class="w-full rounded border px-2 py-1"
									rows="2"
									bind:value={c.description}
									oninput={() => ws.touch()}></textarea>
							</label>
							<label class="block">
								<span class="block text-sm">{t('setup.criterion.kind')}</span>
								<select
									class="w-full rounded border px-2 py-1"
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
									class="w-full rounded border px-2 py-1"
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
									class="w-full rounded border px-2 py-1"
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
									class="w-full rounded border px-2 py-1"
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
										class="w-full rounded border px-2 py-1"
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
											class="w-full rounded border px-2 py-1"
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
			{/each}
		</ul>
		<form
			class="mt-3 flex items-end gap-2"
			onsubmit={(e) => {
				e.preventDefault();
				addCriterion();
			}}
		>
			<label class="flex-1">
				<span class="block text-sm">{t('setup.criterion.new')}</span>
				<input class="w-full rounded border px-2 py-1" bind:value={newCriterion} />
			</label>
			<button class="rounded bg-blue-700 px-3 py-1 text-white">{t('setup.criterion.add')}</button>
		</form>
	</section>
</div>
