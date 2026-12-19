<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { t, type MessageKey } from '$lib/i18n';
	import { Workspace, type WorkspaceInit } from '$lib/client/workspace.svelte';
	import SaveIndicator from '$lib/components/SaveIndicator.svelte';
	import SetupTab from '$lib/components/SetupTab.svelte';
	import OptionsTab from '$lib/components/OptionsTab.svelte';
	import WeightsTab from '$lib/components/WeightsTab.svelte';
	import RateTab from '$lib/components/RateTab.svelte';
	import ResultsTab from '$lib/components/ResultsTab.svelte';
	import DecideTab from '$lib/components/DecideTab.svelte';

	let { data }: { data: WorkspaceInit } = $props();
	// One workspace per decision; the page re-creates this view (via {#key}) when the id changes.
	// svelte-ignore state_referenced_locally
	const ws = new Workspace(data);

	const TABS = ['setup', 'weights', 'options', 'rate', 'results', 'decide'] as const;
	type Tab = (typeof TABS)[number];
	const tab = $derived.by<Tab>(() => {
		const q = page.url.searchParams.get('tab');
		return (TABS as readonly string[]).includes(q ?? '') ? (q as Tab) : 'setup';
	});

	function select(next: Tab) {
		const q = new URLSearchParams(page.url.search);
		q.set('tab', next);
		void goto(`?${q}`, { replace: true, reset: false });
	}

	function onKey(e: KeyboardEvent) {
		const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
		if (!d) return;
		const next = TABS[(TABS.indexOf(tab) + d + TABS.length) % TABS.length];
		select(next);
		queueMicrotask(() => document.getElementById(`tab-${next}`)?.focus());
	}

	function flushOnHide() {
		if (document.visibilityState === 'hidden') void ws.flushAll(true);
	}
</script>

<svelte:head><title>{ws.doc.title} · {t('app.name')}</title></svelte:head>
<svelte:document onvisibilitychange={flushOnHide} />
<svelte:window onpagehide={() => void ws.flushAll(true)} />

<main class="mx-auto max-w-5xl p-4 md:p-8">
	<header class="flex flex-wrap items-center justify-between gap-2">
		<h1 class="text-2xl font-semibold tracking-tight" data-testid="workspace-title">
			{ws.doc.title}
		</h1>
		<SaveIndicator state={ws.saveState} onretry={() => void ws.retryAll()} />
	</header>

	{#if ws.saveState === 'conflict'}
		<div
			role="alert"
			class="mt-3 flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-red-900"
			data-testid="conflict-notice"
		>
			<span>{t('save.conflict')}</span>
			<button class="btn btn-secondary" onclick={() => location.reload()}>
				{t('save.reload')}
			</button>
		</div>
	{/if}
	{#if ws.readOnly}
		<p
			role="status"
			class="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900"
		>
			{t('ws.decidedNotice')}
		</p>
	{/if}

	<div
		role="tablist"
		aria-label={t('ws.tabs')}
		class="mt-5 flex gap-1 overflow-x-auto border-b border-slate-200 [scrollbar-width:none]"
	>
		{#each TABS as id (id)}
			<button
				role="tab"
				id={`tab-${id}`}
				aria-selected={tab === id}
				aria-controls="tabpanel"
				tabindex={tab === id ? 0 : -1}
				class={[
					'-mb-px shrink-0 cursor-pointer rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-150',
					tab === id
						? 'border-accent-600 text-accent-700'
						: 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
				]}
				onclick={() => select(id)}
				onkeydown={onKey}
			>
				{t(`tab.${id}` as MessageKey)}
			</button>
		{/each}
	</div>

	<div id="tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`} class="mt-4">
		{#if tab === 'results'}
			<!-- Outside the read-only fieldset: what-if never persists, so it works on decided decisions. -->
			<ResultsTab {ws} />
		{:else if tab === 'decide'}
			<!-- Outside the fieldset: Reopen and the decision note stay editable when decided. -->
			<DecideTab {ws} />
		{:else}
			<fieldset disabled={ws.readOnly} class="min-w-0">
				{#if tab === 'setup'}
					<SetupTab {ws} />
				{:else if tab === 'weights'}
					<WeightsTab {ws} />
				{:else if tab === 'options'}
					<OptionsTab {ws} />
				{:else}
					<RateTab {ws} />
				{/if}
			</fieldset>
		{/if}
	</div>
</main>
