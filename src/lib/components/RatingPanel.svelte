<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { t } from '$lib/i18n';
	import { renderMarkdown } from '$lib/markdown';
	import type { Workspace } from '$lib/client/workspace.svelte';
	import type { Criterion, Option, Rating } from '$lib/schema';
	import ConfirmDialog from './ConfirmDialog.svelte';
	import LinkEditor from './LinkEditor.svelte';
	import CriterionDescription from './CriterionDescription.svelte';

	let {
		ws,
		option,
		criterion,
		onclose
	}: { ws: Workspace; option: Option; criterion: Criterion; onclose: () => void } = $props();

	const rating = $derived(ws.rating(option.id, criterion.id));
	const disabled = $derived(ws.readOnly);

	const fmt = (n: number) => String(Math.round(n * 1e6) / 1e6);
	// Drafts are strings so the user can type freely; valid drafts are committed to the document.
	let value = $state(untrack(() => ws.rating(option.id, criterion.id)?.value.toString() ?? ''));
	let min = $state(untrack(() => ws.rating(option.id, criterion.id)?.min.toString() ?? ''));
	let max = $state(untrack(() => ws.rating(option.id, criterion.id)?.max.toString() ?? ''));

	const parse = (s: string): number | null =>
		s.trim() === '' || !Number.isFinite(Number(s)) ? null : Number(s);
	const lo = $derived(Math.min(criterion.worst, criterion.best));
	const hi = $derived(Math.max(criterion.worst, criterion.best));

	function check(field: 'value' | 'min' | 'max'): string | null {
		const raw = { value, min, max }[field];
		if (!rating && (field !== 'value' || raw.trim() === '')) return null; // nothing entered yet
		const n = parse(raw);
		if (n === null) return t('rate.err.number');
		if (criterion.kind === 'scale' && (n < lo || n > hi))
			return t('rate.err.range', { lo: fmt(lo), hi: fmt(hi) });
		const v = parse(value);
		if (field === 'min' && v !== null && n > v) return t('rate.err.minValue');
		if (field === 'max' && v !== null && n < v) return t('rate.err.maxValue');
		return null;
	}
	const errs = $derived({ value: check('value'), min: check('min'), max: check('max') });

	function commit(field: 'value' | 'min' | 'max') {
		const n = parse({ value, min, max }[field]);
		if (field === 'value' && !rating) {
			// New ratings start with min = max = value (§5.3).
			if (n !== null && check('value') === null) {
				min = max = String(n);
				ws.createRating(option.id, criterion.id, n);
			}
			return;
		}
		const r = ws.rating(option.id, criterion.id);
		if (!r || n === null || errs[field]) return;
		if (field === 'value') {
			// Untouched range follows the value; an explicit range stays.
			const follows = r.min === r.value && r.max === r.value;
			r.value = n;
			if (follows) {
				r.min = r.max = n;
				min = max = String(n);
			}
		} else r[field] = n;
		ws.ratingsChanged();
	}

	// If the value changed so that min/max became valid (or vice versa) re-commit them.
	function onInput(field: 'value' | 'min' | 'max') {
		commit(field);
		if (field === 'value') {
			if (!errs.min) commit('min');
			if (!errs.max) commit('max');
		}
	}

	let tab = $state<'write' | 'preview'>('write');
	let uploadError = $state(false);
	let confirmClear = $state(false);
	let valueInput = $state<HTMLInputElement>();
	onMount(() => valueInput?.focus());

	async function upload(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		const r = rating;
		if (!file || !r) return;
		uploadError = false;
		try {
			const meta = await ws.upload(file);
			r.attachmentIds.push(meta.id);
			ws.ratingsChanged();
		} catch {
			uploadError = true;
		}
		input.value = '';
	}

	const sizeLabel = (n: number) => (n < 1024 ? `${n} B` : `${Math.ceil(n / 1024)} KB`);
	const field = 'input';
</script>

<aside
	class="card slide-in space-y-4 lg:sticky lg:top-4 lg:self-start"
	aria-labelledby="panel-h"
	data-testid="rating-panel"
>
	<div class="flex items-start justify-between gap-2">
		<h2 id="panel-h" class="text-lg font-semibold">
			{t('rate.panel.title', { option: option.name, criterion: criterion.name })}
		</h2>
		<button class="btn btn-secondary btn-sm" onclick={onclose}>{t('common.close')}</button>
	</div>
	<CriterionDescription text={criterion.description} />
	<p class="text-sm text-slate-700">
		{t(criterion.kind === 'scale' ? 'rate.panel.scale' : 'rate.panel.raw', {
			worst: fmt(criterion.worst),
			best: fmt(criterion.best)
		})}{criterion.unit ? ` (${criterion.unit})` : ''}
	</p>

	<fieldset {disabled} class="space-y-4">
		<div class="grid grid-cols-3 gap-2">
			{#each [['value', 'rate.value'], ['min', 'rate.min'], ['max', 'rate.max']] as const as [f, key] (f)}
				<div>
					<label for={`rating-${f}`} class="block text-sm font-medium">{t(key)}</label>
					{#if f === 'value'}
						<input
							id="rating-value"
							class={field}
							type="number"
							step="any"
							bind:this={valueInput}
							{value}
							aria-invalid={errs.value !== null}
							aria-describedby={errs.value ? 'err-value' : undefined}
							oninput={(e) => {
								value = e.currentTarget.value;
								onInput('value');
							}}
							data-testid="rating-value"
						/>
					{:else if f === 'min'}
						<input
							id="rating-min"
							class={field}
							type="number"
							step="any"
							value={min}
							disabled={!rating}
							aria-invalid={errs.min !== null}
							aria-describedby={errs.min ? 'err-min' : undefined}
							oninput={(e) => {
								min = e.currentTarget.value;
								onInput('min');
							}}
							data-testid="rating-min"
						/>
					{:else}
						<input
							id="rating-max"
							class={field}
							type="number"
							step="any"
							value={max}
							disabled={!rating}
							aria-invalid={errs.max !== null}
							aria-describedby={errs.max ? 'err-max' : undefined}
							oninput={(e) => {
								max = e.currentTarget.value;
								onInput('max');
							}}
							data-testid="rating-max"
						/>
					{/if}
				</div>
			{/each}
		</div>
		{#each [['value', errs.value], ['min', errs.min], ['max', errs.max]] as const as [f, msg] (f)}
			{#if msg}
				<p id={`err-${f}`} role="alert" class="text-sm text-red-700">
					{t(`rate.${f}`)}: {msg}
				</p>
			{/if}
		{/each}

		{#if !rating}
			<p class="text-sm text-slate-700">{t('rate.needValue')}</p>
		{:else}
			{const r = $derived(rating as Rating)}
			<div>
				<label for="rating-confidence" class="block text-sm font-medium">
					{t('rate.confidence')}
				</label>
				<select
					id="rating-confidence"
					class={field}
					value={r.confidence ?? ''}
					onchange={(e) => {
						const v = e.currentTarget.value;
						r.confidence = v === '' ? null : (v as 'low' | 'medium' | 'high');
						ws.ratingsChanged();
					}}
				>
					<option value="">{t('common.none')}</option>
					<option value="low">{t('rate.confidence.low')}</option>
					<option value="medium">{t('rate.confidence.medium')}</option>
					<option value="high">{t('rate.confidence.high')}</option>
				</select>
			</div>

			<div>
				<div class="flex items-center justify-between">
					<label for="rating-justification" class="text-sm font-medium">
						{t('rate.justification')}
					</label>
					<div class="flex gap-1" role="group" aria-label={t('rate.editorMode')}>
						<button
							type="button"
							class={['btn btn-sm btn-secondary', tab === 'write' && 'bg-accent-100']}
							aria-pressed={tab === 'write'}
							onclick={() => (tab = 'write')}
						>
							{t('common.write')}
						</button>
						<button
							type="button"
							class={['btn btn-sm btn-secondary', tab === 'preview' && 'bg-accent-100']}
							aria-pressed={tab === 'preview'}
							onclick={() => (tab = 'preview')}
						>
							{t('common.preview')}
						</button>
					</div>
				</div>
				{#if tab === 'write'}
					<textarea
						id="rating-justification"
						class={field}
						rows="6"
						bind:value={r.justification}
						oninput={() => ws.ratingsChanged()}></textarea>
				{:else}
					<div
						class="prose-sm min-h-24 rounded-lg border border-slate-200 bg-slate-50 p-2 text-sm [&_a]:text-accent-700 [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5"
						data-testid="justification-preview"
					>
						{#if r.justification.trim() === ''}
							<p class="text-slate-700">{t('rate.justification.empty')}</p>
						{:else}
							{@html renderMarkdown(r.justification)}
						{/if}
					</div>
				{/if}
			</div>

			<fieldset>
				<legend class="text-sm font-medium">{t('rate.links')}</legend>
				<LinkEditor
					links={r.links}
					onchange={() => ws.ratingsChanged()}
					testid="rating-links"
					{disabled}
				/>
			</fieldset>

			<fieldset>
				<legend class="text-sm font-medium">{t('rate.files')}</legend>
				{#if r.attachmentIds.length === 0}
					<p class="text-sm text-slate-700">{t('rate.files.none')}</p>
				{:else}
					<ul class="space-y-1" data-testid="rating-files">
						{#each r.attachmentIds as id (id)}
							{const a = $derived(ws.attachment(id))}
							{const name = $derived(a?.filename ?? id)}
							<li class="flex items-center gap-2 text-sm">
								<a
									class="text-accent-700 underline"
									href={`/api/decisions/${ws.id}/attachments/${id}`}
									download={a?.filename}
									aria-label={t('rate.download', { name })}
								>
									{name}
								</a>
								{#if a}<span class="text-slate-700">{sizeLabel(a.sizeBytes)}</span>{/if}
								<button
									type="button"
									class="btn btn-sm btn-secondary"
									aria-label={t('rate.deleteFile', { name })}
									onclick={() => ws.deleteAttachment(option.id, criterion.id, id)}
								>
									{t('common.delete')}
								</button>
							</li>
						{/each}
					</ul>
				{/if}
				<label class="mt-2 block text-sm">
					<span class="block">{t('rate.upload')}</span>
					<input type="file" onchange={upload} data-testid="rating-upload" />
				</label>
				{#if uploadError}
					<p role="alert" class="text-sm text-red-700">{t('rate.upload.failed')}</p>
				{/if}
			</fieldset>

			<button type="button" class="btn btn-danger" onclick={() => (confirmClear = true)}>
				{t('rate.clear')}
			</button>
		{/if}
	</fieldset>
</aside>

<ConfirmDialog
	bind:open={confirmClear}
	title={t('rate.clear.confirm.title')}
	message={t('rate.clear.confirm.message')}
	confirmLabel={t('rate.clear')}
	onconfirm={() => ws.clearRating(option.id, criterion.id)}
/>
