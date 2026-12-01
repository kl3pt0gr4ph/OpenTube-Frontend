<script lang="ts">
	import { onMount, onDestroy, tick } from 'svelte';
	import { browser } from '$app/env';
	import { PUBLIC_PROXY_URL } from '$app/env/public';
	import VideoPlayerError, {
		type ShakaErrorDetail
	} from '#lib/components/video/VideoPlayerError.svelte';
	import type { VideoPlayerConfig } from '#lib/adapters/player.ts';
	import type {
		ShakaPlayerInstance,
		ShakaRequest,
		ShakaUIConfiguration,
		ShakaUIOverlayInstance,
		ShakaVariantChangedEvent
	} from '#lib/player/shaka.ts';
	import {
		DEFAULT_PREFERENCES,
		loadPreferences,
		savePreferences,
		type PlayerPreferences
	} from '#lib/player/preferences.ts';
	import { buildPlayerConfig } from '#lib/player/config.ts';
	import { toProxyUrl } from '#lib/player/proxy.ts';

	let { config }: { config: VideoPlayerConfig } = $props();

	let videoElement: HTMLVideoElement = $state(null!);
	let videoContainer: HTMLDivElement = $state(null!);
	let player: ShakaPlayerInstance | null = null;
	let ui: ShakaUIOverlayInstance | null = null;

	let playerReady = $state(false);

	let loadedUrl: string | null = null;

	let preferences: PlayerPreferences = { ...DEFAULT_PREFERENCES };

	let applyingPreferences = false;

	let playerError = $state<ShakaErrorDetail | null>(null);
	let retrying = $state(false);

	const PROXY_URL = PUBLIC_PROXY_URL || '/proxy';

	function setShakaControlsVisible(visible: boolean) {
		if (!videoContainer) return;
		const controls = videoContainer.querySelector(
			'.shaka-controls-container'
		) as HTMLElement | null;
		if (controls) {
			controls.style.visibility = visible ? '' : 'hidden';
			controls.style.pointerEvents = visible ? '' : 'none';
		}
	}

	function rememberBandwidth() {
		if (!player) return;
		const estimate = player.getStats().estimatedBandwidth;
		if (Number.isFinite(estimate) && estimate > 0) {
			preferences = savePreferences({ bandwidthEstimate: Math.round(estimate) });
		}
	}

	/**
	 * Load or reload the manifest into an already-attached player.
	 * Called on first mount and on retry.
	 */
	async function loadManifest() {
		if (!player) return;

		rememberBandwidth();

		if (!config.manifestUrl) {
			console.error('Manifest URL is empty or undefined');
			playerError = { category: 4, code: 0, severity: 2 };
			await tick();
			setShakaControlsVisible(false);
			return;
		}

		const url = config.manifestUrl;
		const mimeType: string = config.isMuxed ? 'video/mp4' : 'application/dash+xml';

		const playbackUrl: string = config.isMuxed
			? (toProxyUrl(url, { proxyBase: PROXY_URL, origin: window.location.origin }) ?? url)
			: url;

		loadedUrl = url;
		applyingPreferences = true;

		try {
			if (!config.isMuxed) {
				player.configure(buildPlayerConfig(preferences));
			}

			await player.load(playbackUrl, null, mimeType);

			if (!config.isMuxed && preferences.textLanguage) {
				await player.setTextTrackVisibility(true);
			}
			playerError = null;
			await tick();
			setShakaControlsVisible(true);
		} catch (err) {
			console.error('Error loading video player manifest:', err);
			const shakaErr = err as { category?: unknown; code?: number; severity?: number };
			if (typeof shakaErr?.category === 'number') {
				playerError = {
					category: shakaErr.category,
					code: shakaErr.code ?? 0,
					severity: shakaErr.severity ?? 2
				};
			} else {
				playerError = { category: 4, code: 0, severity: 2 };
			}
			await tick();
			setShakaControlsVisible(false);
		} finally {
			applyingPreferences = false;
		}
	}

	$effect(() => {
		const url = config.manifestUrl;
		if (!playerReady || !url || url === loadedUrl) return;
		void loadManifest();
	});

	/**
	 * Shaka event error handler
	 */
	function handleShakaErrorEvent(event: Event) {
		const detail = (event as CustomEvent)?.detail;
		if (!detail) return;

		const { category, code, severity } = detail;

		console.error(
			`Shaka error — category: ${category}, code: ${code}, severity: ${severity}`,
			detail
		);

		playerError = { category, code, severity };
	}

	function handleVariantChanged(event: Event) {
		if (applyingPreferences) return;

		const { oldTrack, newTrack } = event as ShakaVariantChangedEvent;
		if (!newTrack) return;

		const audioChanged =
			oldTrack?.language !== newTrack.language || oldTrack?.primary !== newTrack.primary;
		if (!audioChanged) return;

		preferences = savePreferences({ audioLanguage: newTrack.primary ? '' : newTrack.language });
	}

	function handleTextSelectionChanged() {
		if (applyingPreferences || !player) return;

		if (!player.isTextTrackVisible()) {
			preferences = savePreferences({ textLanguage: '' });
			return;
		}

		const active = player.getTextTracks().find((track) => track.active);
		if (active?.language) {
			preferences = savePreferences({ textLanguage: active.language });
		}
	}

	async function handleRetry() {
		if (retrying) return;
		retrying = true;
		playerError = null;

		await tick();
		setShakaControlsVisible(false);

		loadedUrl = null;
		await loadManifest();
		retrying = false;
	}

	let destroyed = false;

	onMount(async () => {
		if (!browser) return;

		preferences = loadPreferences();

		// Dynamically import Shaka Player only in the browser (no SSR)
		const shakaModule = await import('shaka-player/dist/shaka-player.ui');
		await import('shaka-player/dist/controls.css');
		const shaka = shakaModule.default;

		if (destroyed || !videoElement) return;

		shaka.polyfill.installAll();

		if (!shaka.Player.isBrowserSupported()) {
			console.error('Browser not supported!');
			playerError = { category: 7, code: 0, severity: 2 };
			return;
		}

		try {
			player = new shaka.Player();

			await player.attach(videoElement);

			if (destroyed) return;

			ui = new shaka.ui.Overlay(player, videoContainer, videoElement);

			const config_ui: ShakaUIConfiguration = {
				addSeekBar: true,
				bigButtons: ['play_pause_buffering'],
				controlPanelElements: [
					'play_pause',
					'time_and_duration',
					'mute',
					'volume',
					'spacer',
					'quality',
					'language',
					'captions',
					'overflow_menu',
					'fullscreen'
				],
				showBufferingSpinner: false,
				trackLabelFormat: shaka.ui.Overlay.TrackLabelFormat.LABEL,
				textTrackLabelFormat: shaka.ui.Overlay.TrackLabelFormat.LABEL,
				showAudioCodec: false
			};

			ui.configure(config_ui);

			player.addEventListener('error', handleShakaErrorEvent);
			player.addEventListener('variantchanged', handleVariantChanged);
			player.addEventListener('textchanged', handleTextSelectionChanged);
			player.addEventListener('texttrackvisibility', handleTextSelectionChanged);

			// Request filter to proxy googlevideo.com URLs. Runs for every request type
			const networkingEngine = player.getNetworkingEngine();
			if (networkingEngine) {
				networkingEngine.registerRequestFilter((type: number, request: ShakaRequest) => {
					// The proxy reads the range from a query param, so the header is dropped
					const range: string | undefined = request.headers.Range?.split('=')[1];
					const proxied: string | null = toProxyUrl(request.uris[0], {
						proxyBase: PROXY_URL,
						origin: window.location.origin,
						range
					});
					if (!proxied) return;

					request.uris[0] = proxied;
					if (range) request.headers = {};
				});
			}

			await loadManifest();
			playerReady = true;
		} catch (error) {
			console.error('Error initializing video player:', error);
			playerError = { category: 7, code: 0, severity: 2 };
			await tick();
			setShakaControlsVisible(false);
		}
	});

	onDestroy(() => {
		rememberBandwidth();

		destroyed = true;
		playerReady = false;

		const localUi = ui;
		const localPlayer = player;
		ui = null;
		player = null;

		void (async () => {
			try {
				if (localUi) {
					await localUi.destroy();
				} else if (localPlayer) {
					await localPlayer.destroy();
				}
			} catch (err) {
				console.error('Error destroying video player:', err);
			}
		})();
	});
</script>

<div bind:this={videoContainer} class="video-container">
	<video
		id="video"
		data-testid="video-player"
		bind:this={videoElement}
		class="video-player"
		poster={config.poster}
		playsinline
	>
		<track kind="captions" label="Captions" />
	</video>

	{#if playerError && !retrying}
		<div class="error-overlay">
			<VideoPlayerError error={playerError} onRetry={handleRetry} {retrying} />
		</div>
	{/if}
</div>

<style>
	.video-container {
		position: relative;
		width: 100%;
		max-width: 1280px;
		margin: 0 auto;
		background: black;
	}

	.video-player {
		width: 100%;
		height: auto;
	}

	.error-overlay {
		position: absolute;
		inset: 0;
		z-index: 10;
	}

	:global(.shaka-overflow-menu) {
		background: rgba(35, 35, 35, 0.95);
		border: 1px solid rgba(255, 255, 255, 0.1);
	}
</style>
