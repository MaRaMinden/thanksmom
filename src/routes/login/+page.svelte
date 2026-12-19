<script lang="ts">
	import { t } from '$lib/i18n';
	let { form } = $props();
</script>

<svelte:head><title>{t('login.title')} · {t('app.name')}</title></svelte:head>

<main class="mx-auto max-w-sm p-6">
	<h1 class="text-2xl font-semibold">{t('login.title')}</h1>
	<form method="POST" class="mt-4 space-y-3">
		<div>
			<label for="password" class="block text-sm font-medium">{t('login.password')}</label>
			<input
				id="password"
				name="password"
				type="password"
				required
				autocomplete="current-password"
				class="mt-1 input"
			/>
		</div>
		{#if form?.error}
			<p role="alert" class="text-sm text-red-700">{form.error}</p>
		{/if}
		<button class="btn btn-primary w-full">{t('login.submit')}</button>
	</form>
</main>
