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
	<div class="flex items-center gap-2" data-testid="save-indicator">
		<span
			role="status"
			class={[
				'pill transition-colors duration-200',
				bad
					? 'border-red-200 bg-red-50 font-medium text-red-800'
					: state === 'saved'
						? 'border-emerald-200 bg-emerald-50 text-emerald-900'
						: 'border-slate-200 bg-white text-slate-700'
			]}
		>
			<span
				aria-hidden="true"
				class={[
					'h-2 w-2 rounded-full',
					bad ? 'bg-red-600' : state === 'saved' ? 'bg-emerald-600' : 'animate-pulse bg-slate-400'
				]}
			></span>
			{text}
		</span>
		{#if state === 'failed'}
			<button class="btn btn-sm btn-danger" onclick={onretry}>
				{t('save.retry')}
			</button>
		{/if}
	</div>
{/if}
