<script lang="ts">
	import { page } from '$app/state';
	import { t } from '$lib/i18n';
	let { children, data } = $props();
	let menuOpen = $state(false);
</script>

<div class="flex min-h-screen flex-col md:flex-row">
	<nav
		class="border-b border-slate-200 bg-white px-4 py-3 md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:overflow-y-auto md:border-r md:border-b-0"
		aria-label={t('nav.main')}
	>
		<div class="flex items-center justify-between">
			<a href="/" class="text-lg font-semibold tracking-tight text-accent-700">{t('app.name')}</a>
			<button
				class="btn btn-secondary btn-sm md:hidden"
				aria-expanded={menuOpen}
				aria-controls="nav-menu"
				onclick={() => (menuOpen = !menuOpen)}
			>
				{t('nav.menu')}
			</button>
		</div>
		<div id="nav-menu" class={[menuOpen ? 'block' : 'hidden', 'md:block']}>
			<div class="mt-3 flex flex-wrap gap-2">
				<a href="/" class="btn btn-secondary btn-sm">{t('nav.new')}</a>
				<a href="/templates" class="btn btn-secondary btn-sm">{t('nav.templates')}</a>
				<form method="POST" action="/logout">
					<button class="btn btn-secondary btn-sm">{t('auth.logout')}</button>
				</form>
			</div>
			{#if data.decisions.length > 0}
				<h2 class="mt-5 text-xs font-semibold tracking-wide text-slate-600 uppercase">
					{t('nav.decisions')}
				</h2>
				<ul
					class="mt-2 max-h-64 space-y-0.5 overflow-y-auto md:max-h-none"
					data-testid="sidebar-list"
				>
					{#each data.decisions as d (d.id)}
						<li>
							<a
								href={`/d/${d.id}`}
								class={[
									'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors duration-150',
									page.params.id === d.id
										? 'bg-accent-50 font-medium text-accent-800'
										: 'text-slate-700 hover:bg-slate-100'
								]}
								aria-current={page.params.id === d.id ? 'page' : undefined}
							>
								<span class="truncate">{d.title}</span>
								<span
									class={[
										'shrink-0 rounded-full px-2 py-0.5 text-xs',
										d.status === 'decided'
											? 'bg-emerald-100 text-emerald-900'
											: 'bg-slate-100 text-slate-700'
									]}
								>
									{t(`status.${d.status}`)}
								</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</nav>
	<div class="min-w-0 flex-1">{@render children()}</div>
</div>
