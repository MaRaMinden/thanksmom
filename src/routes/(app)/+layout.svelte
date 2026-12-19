<script lang="ts">
	import { page } from '$app/state';
	import { t } from '$lib/i18n';
	let { children, data } = $props();
</script>

<div class="flex min-h-screen flex-col md:flex-row">
	<nav
		class="border-b bg-slate-100 p-3 md:w-64 md:shrink-0 md:border-r md:border-b-0"
		aria-label={t('nav.main')}
	>
		<a href="/" class="block text-lg font-semibold">{t('app.name')}</a>
		<div class="mt-3 flex flex-wrap gap-2 text-sm">
			<a href="/" class="rounded border bg-white px-2 py-1">{t('nav.new')}</a>
			<a href="/templates" class="rounded border bg-white px-2 py-1">{t('nav.templates')}</a>
			<form method="POST" action="/logout">
				<button class="rounded border bg-white px-2 py-1">{t('auth.logout')}</button>
			</form>
		</div>
		{#if data.decisions.length > 0}
			<h2 class="mt-4 text-xs font-semibold tracking-wide text-slate-700 uppercase">
				{t('nav.decisions')}
			</h2>
			<ul class="mt-1 max-h-48 space-y-1 overflow-y-auto md:max-h-none" data-testid="sidebar-list">
				{#each data.decisions as d (d.id)}
					<li>
						<a
							href={`/d/${d.id}`}
							class={[
								'flex items-center justify-between gap-2 rounded px-2 py-1 hover:bg-slate-200',
								page.params.id === d.id && 'bg-slate-300'
							]}
							aria-current={page.params.id === d.id ? 'page' : undefined}
						>
							<span class="truncate">{d.title}</span>
							<span
								class={[
									'shrink-0 rounded px-1.5 text-xs',
									d.status === 'decided' ? 'bg-green-200 text-green-900' : 'bg-slate-200'
								]}
							>
								{t(`status.${d.status}`)}
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</nav>
	<div class="min-w-0 flex-1">{@render children()}</div>
</div>
