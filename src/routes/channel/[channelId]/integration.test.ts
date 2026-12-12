import { describe, it, expect, vi, beforeEach } from 'vitest';
import channelDetailsResponseFixture from '../../../tests/fixtures/api/channelDetailsApiResponse.json';
import channelVideosResponseFixture from '../../../tests/fixtures/api/channelVideosApiResponse.json';
import channelDetailsFixture from '../../../tests/fixtures/adapters/channelDetailsAdaptedResponse.json';
import channelVideosFixture from '../../../tests/fixtures/adapters/channelVideosAdaptedResponse.json';
import thumbnailFallback from '#lib/assets/placeholders/thumbnailFallback.svg';

// Mock only the HTTP boundary — real adapters run so the full pipeline
// (API response → adapter → page data) is exercised end-to-end.
vi.mock('#lib/api/channel.ts', () => ({
	getChannelInfo: vi.fn(),
	getChannelVideos: vi.fn()
}));

// Mock asset imports (no real files available in test environment)
vi.mock('#lib/assets/placeholder/thumbnailFallback.svg', () => ({
	default: '/thumbnailFallback.svg'
}));

vi.mock('#lib/assets/placeholder/logofallback.svg', () => ({
	default: '/logofallback.svg'
}));

// Mock extractIdFromUrl so URL parsing doesn't pull in unrelated deps
vi.mock('#lib/utils/streamSelection.ts', () => ({
	extractIdFromUrl: vi.fn((url: string) => {
		const match = url.match(/[?&]v=([^&]+)/);
		return match ? match[1] : (url.split('/').at(-1) ?? '');
	})
}));

import {
	type ChannelInfoApiResponse,
	type ChannelVideosApiResponse,
	getChannelInfo,
	getChannelVideos
} from '#lib/api/channel.ts';
import { loadChannelData } from '#lib/loaders/channel.ts';
import { ApiError } from '#lib/api/errors.ts';
import type { ChannelConfig, ChannelVideoPage } from '#lib/adapters/channel.ts';

const infoResponse = channelDetailsResponseFixture as unknown as ChannelInfoApiResponse;
const videosResponse = channelVideosResponseFixture as unknown as ChannelVideosApiResponse;
const expectedChannel = channelDetailsFixture as ChannelConfig;
const expectedVideos = channelVideosFixture as ChannelVideoPage;

const mockFetch = vi.fn() as unknown as typeof globalThis.fetch;

const loadChannel = (channelId = 'glitch-channel-id') => loadChannelData(channelId, mockFetch);

beforeEach(() => {
	vi.clearAllMocks();
	vi.mocked(getChannelInfo).mockResolvedValue(infoResponse);
	vi.mocked(getChannelVideos).mockResolvedValue(videosResponse);
});

describe('Channel +page.ts — integration', () => {
	describe('Successful full pipeline', () => {
		it('should return adapted channel and videos matching the known-good fixtures', async () => {
			const result = await loadChannel();

			expect(result.channel).toEqual({
				...expectedChannel,
				videoCount: expectedVideos.items.length
			});
			expect(result.videos).toEqual(expectedVideos.items);
			expect(result.nextPage).toEqual(expectedVideos.nextPage);
		});

		it('should list the tabs the channel has', async () => {
			const tab = (name: string) => ({ url: '', id: 'glitch-channel-id', contentFilters: [name] });
			vi.mocked(getChannelInfo).mockResolvedValue({
				...infoResponse,
				tabs: [tab('videos'), tab('shorts'), tab('playlists')]
			});

			const result = await loadChannel();

			expect(result.tabs).toEqual(['videos', 'shorts', 'playlists']);
		});

		it('should pass the channelId from params to both API calls exactly once each', async () => {
			await loadChannel('some-other-channel');

			// Both calls fire concurrently via Promise.all
			expect(getChannelInfo).toHaveBeenCalledWith('some-other-channel', mockFetch);
			expect(getChannelVideos).toHaveBeenCalledWith('some-other-channel', mockFetch);
			expect(getChannelInfo).toHaveBeenCalledTimes(1);
			expect(getChannelVideos).toHaveBeenCalledTimes(1);
		});

		it('should pass the asset placeholder fallbacks through to the videos adapter', async () => {
			const responseWithNoThumbnails: ChannelVideosApiResponse = {
				...videosResponse,
				items: [{ ...videosResponse.items[0], thumbnails: [] }]
			};
			vi.mocked(getChannelVideos).mockResolvedValue(responseWithNoThumbnails);

			const result = await loadChannel();

			expect(result.videos[0].thumbnail).toBe(thumbnailFallback);
		});
	});

	describe('Partial degradation (videos fetch fails)', () => {
		it('should still return adapted channel data with empty videos', async () => {
			vi.mocked(getChannelVideos).mockRejectedValue(new Error('Videos unavailable'));

			const result = await loadChannel();

			expect(result.channel).toEqual(expectedChannel);
			expect(result.videos).toEqual([]);
		});
	});

	describe('Fatal error handling', () => {
		it('should throw a failed channel fetch to the error page', async () => {
			vi.mocked(getChannelInfo).mockRejectedValue(
				new ApiError({ status: 410, errorCode: 'ACCOUNT_TERMINATED', message: 'Gone.' })
			);

			await expect(loadChannel()).rejects.toMatchObject({
				status: 410,
				body: { status: 410, errorCode: 'ACCOUNT_TERMINATED', message: 'Gone.' }
			});
		});

		it('should rethrow anything that is not an ApiError unchanged', async () => {
			vi.mocked(getChannelInfo).mockRejectedValue('a plain string error');

			await expect(loadChannel()).rejects.toBe('a plain string error');
		});

		it('should let an adapter bug through for handleError to report as a 500', async () => {
			vi.mocked(getChannelInfo).mockResolvedValue(null as unknown as ChannelInfoApiResponse);

			await expect(loadChannel()).rejects.toThrow(TypeError);
		});
	});
});
