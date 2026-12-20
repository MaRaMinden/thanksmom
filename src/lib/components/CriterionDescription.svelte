<script lang="ts">
	import { tick } from 'svelte';
	import { t } from '$lib/i18n';
	import { renderMarkdown } from '$lib/markdown';

	let { text, align = 'left' }: { text: string; align?: 'left' | 'right' } = $props();
	const html = $derived(text.trim() === '' ? '' : renderMarkdown(text));

	let expanded = $state(false);
	let overflows = $state(false);
	let box = $state<HTMLElement>();

	// Measure while clamped; the button stays available once the text has been expanded.
	$effect(() => {
		html;
		if (!box) return;
		expanded = false;
		tick().then(() => {
			if (box) overflows = box.scrollHeight > box.clientHeight + 1;
		});
	});
</script>

{#if html}
	<div class={['text-xs text-slate-700', align === 'right' && 'text-right']}>
		<div
			bind:this={box}
			class={['prose-desc', !expanded && 'line-clamp-3']}
			data-testid="criterion-desc"
		>
			{@html html}
		</div>
		{#if overflows || expanded}
			<button
				type="button"
				class="mt-0.5 text-xs font-medium text-blue-800 underline"
				aria-expanded={expanded}
				onclick={() => (expanded = !expanded)}
			>
				{expanded ? t('desc.less') : t('desc.more')}
			</button>
		{/if}
	</div>
{/if}

<style>
	.prose-desc :global(p) {
		margin: 0;
	}
	.prose-desc :global(p + p),
	.prose-desc :global(ul),
	.prose-desc :global(ol) {
		margin-top: 0.25rem;
	}
	.prose-desc :global(ul) {
		list-style: disc;
		padding-left: 1.1rem;
	}
	.prose-desc :global(ol) {
		list-style: decimal;
		padding-left: 1.1rem;
	}
	.prose-desc :global(a) {
		color: #1e40af;
		text-decoration: underline;
	}
</style>
