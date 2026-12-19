<script lang="ts">
	import { t } from '$lib/i18n';
	import type { Workspace } from '$lib/client/workspace.svelte';
	import { compute, toModel } from '$lib/engine';
	import type { DecisionDoc, RatingsDoc } from '$lib/schema';

	let { ws }: { ws: Workspace } = $props();
	const doc = $derived(ws.doc);

	// Only the top-ranked option is needed here, so skip the Monte Carlo run.
	const top = $derived(
		compute(
			toModel(
				$state.snapshot(ws.doc) as DecisionDoc,
				$state.snapshot(ws.ratings.doc) as RatingsDoc,
				{
					iterations: 1
				}
			)
		).topOptionId
	);
	const chosen = $derived(
		doc.chosenOptionId && doc.options.some((o) => o.id === doc.chosenOptionId)
			? doc.chosenOptionId
			: top
	);
	const name = (id: string | null) => doc.options.find((o) => o.id === id)?.name ?? '';
	const differs = $derived(chosen !== null && top !== null && chosen !== top);
	const decided = $derived(doc.status === 'decided');

	let error = $state(false);
	let copied = $state(false);
	let tplName = $state('');
	let tplSaved = $state(false);

	function choose(id: string) {
		doc.chosenOptionId = id || null;
		ws.touch();
	}

	async function markDecided() {
		if (!chosen) return;
		await ws.flushAll(); // pending rating edits must reach the server before it locks
		doc.chosenOptionId = chosen;
		doc.status = 'decided';
		doc.decidedAt = new Date().toISOString();
		ws.touch();
	}

	function reopen() {
		doc.status = 'draft';
		doc.decidedAt = null;
		ws.touch();
	}

	async function call(url: string, init: RequestInit) {
		error = false;
		try {
			const res = await fetch(url, init);
			if (!res.ok) throw new Error(String(res.status));
			return (await res.json()) as Record<string, unknown>;
		} catch {
			error = true;
			return null;
		}
	}

	async function createShare() {
		const out = await call(`/api/decisions/${ws.id}/share`, { method: 'POST' });
		if (out) ws.shareToken = out.token as string;
	}

	async function revokeShare() {
		if (await call(`/api/decisions/${ws.id}/share`, { method: 'DELETE' })) ws.shareToken = null;
	}

	const shareUrl = $derived(
		ws.shareToken && typeof location !== 'undefined' ? `${location.origin}/s/${ws.shareToken}` : ''
	);

	async function copy() {
		try {
			await navigator.clipboard.writeText(shareUrl);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			error = true;
		}
	}

	async function saveTemplate(e: Event) {
		e.preventDefault();
		tplSaved = false;
		await ws.flushAll(); // the template is built from the stored document
		const out = await call('/api/templates', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ decisionId: ws.id, name: tplName.trim() })
		});
		if (out) {
			tplSaved = true;
			tplName = '';
		}
	}
</script>

<div class="max-w-3xl space-y-8">
	{#if error}
		<p role="alert" class="text-red-700">{t('decide.error')}</p>
	{/if}

	<section aria-labelledby="dec-h" class="space-y-3">
		<h2 id="dec-h" class="text-lg font-semibold">{t('tab.decide')}</h2>
		{#if doc.options.length === 0}
			<p class="text-slate-700">{t('decide.needOptions')}</p>
		{:else}
			<label class="block max-w-sm">
				<span class="block text-sm font-medium">{t('decide.chosen')}</span>
				<select
					class="w-full rounded border px-2 py-1"
					value={chosen ?? ''}
					disabled={decided}
					onchange={(e) => choose(e.currentTarget.value)}
					data-testid="chosen-option"
				>
					{#each doc.options as o (o.id)}
						<option value={o.id}>{o.name}{o.id === top ? t('decide.top') : ''}</option>
					{/each}
				</select>
			</label>
			{#if differs}
				<p role="status" class="rounded bg-amber-100 p-2 text-amber-900" data-testid="differs-note">
					{t('decide.differs', { top: name(top) })}
				</p>
			{/if}
		{/if}

		<label class="block">
			<span class="block text-sm font-medium">{t('decide.note')}</span>
			<textarea
				class="w-full rounded border px-2 py-1"
				rows="6"
				bind:value={doc.decisionNote}
				oninput={() => ws.touch()}
				data-testid="decision-note"></textarea>
		</label>

		<div class="flex flex-wrap items-center gap-3">
			{#if decided}
				<button class="rounded border bg-white px-3 py-1" onclick={reopen}>
					{t('decide.reopen')}
				</button>
				<span data-testid="decided-on">
					{t('decide.decidedOn', { date: (doc.decidedAt ?? '').slice(0, 10) })}
				</span>
			{:else}
				<button
					class="rounded bg-blue-700 px-3 py-1 text-white disabled:opacity-50"
					disabled={!chosen}
					onclick={markDecided}
				>
					{t('decide.markDecided')}
				</button>
			{/if}
			<a class="rounded border bg-white px-3 py-1" href={`/d/${ws.id}/report.md`} download>
				{t('decide.report')}
			</a>
		</div>
	</section>

	<section aria-labelledby="share-h" class="space-y-2">
		<h2 id="share-h" class="text-lg font-semibold">{t('decide.share')}</h2>
		{#if ws.shareToken}
			<label class="block">
				<span class="block text-sm font-medium">{t('decide.share.url')}</span>
				<input
					class="w-full rounded border bg-slate-50 px-2 py-1"
					readonly
					value={shareUrl}
					data-testid="share-url"
				/>
			</label>
			<div class="flex flex-wrap items-center gap-2">
				<button class="rounded border bg-white px-3 py-1" onclick={copy}>
					{t('decide.share.copy')}
				</button>
				<button class="rounded border border-red-700 px-3 py-1 text-red-800" onclick={revokeShare}>
					{t('decide.share.revoke')}
				</button>
				<span role="status" class="text-sm text-green-800">
					{copied ? t('decide.share.copied') : ''}
				</span>
			</div>
		{:else}
			<p class="text-slate-700">{t('decide.share.none')}</p>
			<button class="rounded border bg-white px-3 py-1" onclick={createShare}>
				{t('decide.share.create')}
			</button>
		{/if}
	</section>

	<section aria-labelledby="tpl-h" class="space-y-2">
		<h2 id="tpl-h" class="text-lg font-semibold">{t('decide.saveTemplate')}</h2>
		<form class="flex flex-wrap items-end gap-2" onsubmit={saveTemplate}>
			<label class="min-w-48 flex-1">
				<span class="block text-sm font-medium">{t('decide.template.name')}</span>
				<input class="w-full rounded border px-2 py-1" bind:value={tplName} required />
			</label>
			<button
				class="rounded border bg-white px-3 py-1 disabled:opacity-50"
				disabled={!tplName.trim()}
			>
				{t('decide.template.save')}
			</button>
		</form>
		<p role="status" class="text-sm text-green-800">{tplSaved ? t('decide.template.saved') : ''}</p>
	</section>
</div>
