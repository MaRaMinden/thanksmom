<script lang="ts">
	import '../app.css';
	import { t } from '$lib/i18n';
	let { children, data } = $props();
</script>

{#if data.noAdminPassword}
	<div role="status" class="bg-yellow-200 px-4 py-2 text-sm text-yellow-900">
		{t('banner.noPassword')}
	</div>
{/if}
{@render children()}
