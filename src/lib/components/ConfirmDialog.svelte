<script lang="ts">
	import { t } from '$lib/i18n';

	let {
		open = $bindable(false),
		title,
		message,
		confirmLabel = t('common.delete'),
		onconfirm
	}: {
		open: boolean;
		title: string;
		message: string;
		confirmLabel?: string;
		onconfirm: () => void;
	} = $props();

	let dialog: HTMLDialogElement;
	$effect(() => {
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	});
</script>

<dialog
	bind:this={dialog}
	aria-labelledby="confirm-title"
	class="m-auto w-full max-w-sm rounded-lg p-5 shadow-xl backdrop:bg-black/40"
	onclose={() => (open = false)}
>
	<h2 id="confirm-title" class="text-lg font-semibold">{title}</h2>
	<p class="mt-2 text-slate-700">{message}</p>
	<div class="mt-4 flex justify-end gap-2">
		<button class="rounded border px-3 py-1" onclick={() => (open = false)}>
			{t('common.cancel')}
		</button>
		<button
			class="rounded bg-red-700 px-3 py-1 text-white"
			data-testid="confirm-ok"
			onclick={() => {
				open = false;
				onconfirm();
			}}
		>
			{confirmLabel}
		</button>
	</div>
</dialog>
