<script lang="ts">
	import { t } from '$lib/i18n';
	import type { SaveState } from '$lib/client/workspace.svelte';

	let { state, onretry }: { state: SaveState; onretry: () => void } = $props();

	const text = $derived(
		state === 'saved'
			? t('save.saved')
			: state === 'saving' || state === 'dirty'
				? t('save.saving')
				: state === 'retrying'
					? t('save.retrying')
					: state === 'invalid'
						? t('save.invalid')
						: state === 'failed'
							? t('save.failed')
							: ''
	);
	const bad = $derived(state === 'retrying' || state === 'failed' || state === 'invalid');
</script>

{#if state !== 'conflict'}
	<div class="flex items-center gap-2 text-sm" data-testid="save-indicator">
		<span role="status" class={bad ? 'font-medium text-red-700' : 'text-slate-700'}>{text}</span>
		{#if state === 'failed'}
			<button class="rounded border border-red-700 px-2 py-0.5 text-red-700" onclick={onretry}>
				{t('save.retry')}
			</button>
		{/if}
	</div>
{/if}
