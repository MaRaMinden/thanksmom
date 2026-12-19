<script lang="ts">
	import { t } from '$lib/i18n';
	import type { Workspace } from '$lib/client/workspace.svelte';
	import LinkEditor from './LinkEditor.svelte';

	let { ws }: { ws: Workspace } = $props();
	const doc = $derived(ws.doc);

	let newOption = $state('');
	function addOption() {
		const name = newOption.trim();
		if (!name) return;
		ws.addOption(name);
		newOption = '';
	}
</script>

<div class="space-y-8">
	<section aria-labelledby="options-h">
		<h2 id="options-h" class="text-lg font-semibold">{t('setup.options')}</h2>
		<p class="mt-1 text-sm text-slate-700">{t('options.hint')}</p>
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
</div>
