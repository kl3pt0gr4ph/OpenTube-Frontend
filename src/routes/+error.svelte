<script lang="ts">
	import { page } from '$app/state';
	import { dev } from '$app/env';
	import ErrorCard from '#lib/components/ErrorCard.svelte';
	import { adaptErrorCode, errorSubjectForRoute } from '#lib/adapters/error.ts';

	let config = $derived(
		adaptErrorCode(page.error?.errorCode ?? 'UNKNOWN_ERROR', errorSubjectForRoute(page.route.id))
	);

	let detail = $derived(dev ? page.error?.detail : undefined);
</script>

<svelte:head>
	<title>{config.title} · OpenTube</title>
</svelte:head>

{#snippet devDetail()}
	<details>
		<summary class="cursor-pointer">{page.status} · {config.errorCode}</summary>
		<pre class="mt-2 overflow-x-auto text-xs break-words whitespace-pre-wrap">{detail}</pre>
	</details>
{/snippet}

<div class="flex min-h-screen items-center justify-center px-4">
	<ErrorCard
		variant={config.variant}
		title={config.title}
		message={config.message}
		showRetry={config.retryable}
		onRetry={() => window.location.reload()}
		children={detail ? devDetail : undefined}
	/>
</div>
