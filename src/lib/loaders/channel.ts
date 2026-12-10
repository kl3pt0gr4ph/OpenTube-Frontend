import { getChannelInfo, getChannelVideos } from '#lib/api/channel.ts';
import {
	adaptChannelInfo,
	adaptChannelTabs,
	adaptChannelVideos,
	type ChannelConfig,
	type ChannelVideoPage
} from '#lib/adapters/channel.ts';
import thumbnailPlaceholder from '#lib/assets/placeholders/thumbnailFallback.svg';
import logoPlaceholder from '#lib/assets/placeholders/logofallback.svg';
import { pageError } from '#lib/loaders/pageError.ts';
import { type ChannelPageData } from '../../routes/channel/[channelId]/+page';

export async function loadChannelData(
	channelId: string,
	fetch: typeof globalThis.fetch
): Promise<ChannelPageData> {
	try {
		const [info, videosResponse] = await Promise.all([
			getChannelInfo(channelId, fetch),
			getChannelVideos(channelId, fetch).catch((error) => {
				console.warn('Failed to fetch channel videos:', error);
				return null;
			})
		]);

		const videoPage: ChannelVideoPage = adaptChannelVideos(
			videosResponse,
			thumbnailPlaceholder,
			logoPlaceholder
		);

		const channel: ChannelConfig = adaptChannelInfo(info, videoPage.items.length);

		return {
			channel,
			tabs: adaptChannelTabs(info.tabs),
			videos: videoPage.items,
			nextPage: videoPage.nextPage
		};
	} catch (error) {
		pageError(error);
	}
}
