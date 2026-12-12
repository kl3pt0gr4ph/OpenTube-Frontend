import { getSearchResults, type SearchApiResponse } from '#lib/api/search.ts';
import { adaptSearchResults, type SearchResultsPage } from '#lib/adapters/search.ts';
import thumbnailPlaceholder from '#lib/assets/placeholders/thumbnailFallback.svg';
import avatarPlaceholder from '#lib/assets/placeholders/logofallback.svg';
import { pageError } from '#lib/loaders/pageError.ts';
import type { PageLoad } from './$types';

const emptyResults: SearchResultsPage = { items: [], nextPage: null, hasNextPage: false };

export interface LoadSearchResponse {
	results: SearchResultsPage;
	query: string;
	sortFilter?: string;
}

export const load: PageLoad = async ({ url, fetch }): Promise<LoadSearchResponse> => {
	const query: string = url.searchParams.get('query') ?? '';
	const sortFilter: string = url.searchParams.get('sort') ?? 'asc';

	if (!query.trim()) {
		return { results: emptyResults, query: '' };
	}

	try {
		// Fetch raw search data from API
		const searchData: SearchApiResponse = await getSearchResults(query, sortFilter, fetch);

		// Transform data using adapter
		const results: SearchResultsPage = adaptSearchResults(
			searchData,
			thumbnailPlaceholder,
			avatarPlaceholder
		);

		return { results, query, sortFilter };
	} catch (error) {
		pageError(error);
	}
};
