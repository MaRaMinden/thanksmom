<script lang="ts">
	import WorkspaceView from '$lib/components/WorkspaceView.svelte';
	let { data } = $props();
</script>

{#key data.id}
	<WorkspaceView {data} />
{/key}
