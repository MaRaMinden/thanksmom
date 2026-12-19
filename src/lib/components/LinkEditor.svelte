<script lang="ts">
	import { t } from '$lib/i18n';
	import type { Link } from '$lib/schema';

	let {
		links,
		onchange,
		disabled = false,
		testid
	}: { links: Link[]; onchange: () => void; disabled?: boolean; testid: string } = $props();

	let url = $state('');
	let title = $state('');
	let invalid = $state(false);

	const isHttp = (s: string) => {
		try {
			const p = new URL(s).protocol;
			return p === 'http:' || p === 'https:';
		} catch {
			return false;
		}
	};

	function add() {
		const u = url.trim();
		if (!isHttp(u)) {
			invalid = true;
			return;
		}
		invalid = false;
		links.push({ url: u, title: title.trim() || null });
		url = '';
		title = '';
		onchange();
	}
</script>

<div data-testid={testid}>
	{#if links.length === 0}
		<p class="text-sm text-slate-700">{t('links.none')}</p>
	{:else}
		<ul class="space-y-1">
			{#each links as link, i (i)}
				<li class="flex items-center gap-2 text-sm">
					<a
						href={link.url}
						target="_blank"
						rel="noopener noreferrer nofollow"
						class="text-blue-800 underline"
					>
						{link.title ?? link.url}
					</a>
					<button
						type="button"
						class="rounded border px-1.5 text-xs"
						{disabled}
						aria-label={t('links.removeLabel', { name: link.title ?? link.url })}
						onclick={() => {
							links.splice(i, 1);
							onchange();
						}}
					>
						{t('common.remove')}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	{#if !disabled}
		<div class="mt-2 grid gap-2 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
			<label class="text-sm">
				<span class="block">{t('links.url')}</span>
				<input
					class="w-full rounded border px-2 py-1"
					type="url"
					bind:value={url}
					aria-invalid={invalid}
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							add();
						}
					}}
				/>
			</label>
			<label class="text-sm">
				<span class="block">{t('links.title')}</span>
				<input
					class="w-full rounded border px-2 py-1"
					bind:value={title}
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							add();
						}
					}}
				/>
			</label>
			<button type="button" class="rounded border px-3 py-1" onclick={add}>{t('links.add')}</button>
		</div>
		{#if invalid}
			<p role="alert" class="mt-1 text-sm text-red-700">{t('links.invalid')}</p>
		{/if}
	{/if}
</div>
