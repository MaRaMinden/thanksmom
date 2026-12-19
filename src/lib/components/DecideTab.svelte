<script lang="ts">
	import type { Workspace } from '$lib/client/workspace.svelte';
	let { ws }: { ws: Workspace } = $props();
</script>

<p>{ws.id}</p>
