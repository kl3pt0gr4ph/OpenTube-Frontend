import { describe, it, expect, vi } from 'vitest';
import { load } from './+page';
import searchResponseFixture from '../../tests/fixtures/api/searchApiResponse.json';
import type { NextPage } from '#lib/api/types.ts';
import type { SearchResultConfig, VideoSearchResultConfig } from '#lib/adapters/search.ts';

interface LoadResponse {
	results: {
		items: SearchResultConfig[];
		nextPage: NextPage | null;
		hasNextPage: boolean | undefined;
	};
	query: string;
	sortFilter: string;
}

const okFetch = () =>
	vi.fn().mockResolvedValue({ ok: true, json: async () => searchResponseFixture });

const runLoad = (fetch: ReturnType<typeof vi.fn>, search: string) =>
	load({
		url: new URL(`https://opentube.com/results${search}`),
		fetch,
		params: {},
		route: { id: '/results' },
		data: {}
	} as never) as Promise<LoadResponse>;

describe('results load function integration', () => {
	it('loads search results through the complete pipeline', async () => {
		const fetch = okFetch();

		const search = await runLoad(fetch, '?query=murder%20drones&sort=desc');

		expect(fetch).toHaveBeenCalledWith(
			expect.stringContaining('/search?searchString=murder%20drones&sortFilter=desc')
		);

		// fixture: 5 items, 1 invalid (filtered) → 2 streams + 1 channel + 1 playlist
		expect(search.results.items).toHaveLength(4);
		expect(search.results.items.filter((r) => r.type === 'stream')).toHaveLength(2);
		expect(search.results.items.filter((r) => r.type === 'channel')).toHaveLength(1);
		expect(search.results.items.filter((r) => r.type === 'playlist')).toHaveLength(1);

		const pilot = search.results.items.find(
			(r): r is VideoSearchResultConfig =>
				r.type === 'stream' && (r as VideoSearchResultConfig).title === 'MURDER DRONES - Pilot'
		);
		expect(pilot).toBeDefined();

		expect(search.query).toBe('murder drones');
		expect(search.sortFilter).toBe('desc');
	});

	it.each([
		['defaults to asc when ?sort is absent', '?query=test', 'asc'],
		['passes a custom ?sort through', '?query=test&sort=date', 'date']
	])('%s', async (_label, params, expected) => {
		const fetch = okFetch();

		const search = await runLoad(fetch, params);

		expect(fetch).toHaveBeenCalledWith(expect.stringContaining(`sortFilter=${expected}`));
		expect(search.sortFilter).toBe(expected);
	});

	describe('empty query handling', () => {
		it.each([
			['missing query param', ''],
			['empty query', '?query='],
			['whitespace-only query', '?query=%20%20%20']
		])('returns empty results without fetching for %s', async (_label, params) => {
			const fetch = vi.fn();

			const search = await runLoad(fetch, params);

			expect(fetch).not.toHaveBeenCalled();
			expect(search).toEqual({
				results: { items: [], nextPage: null, hasNextPage: false },
				query: '',
			});
		});
	});

	describe('error handling', () => {
		it('throws an API error to the error page', async () => {
			const fetch = vi.fn(
				async () =>
					new Response(JSON.stringify({ errorCode: 'UPSTREAM_BLOCKED', message: 'Blocked.' }), {
						status: 503
					})
			);

			await expect(runLoad(fetch, '?query=error%20test&sort=asc')).rejects.toMatchObject({
				status: 503,
				body: { status: 503, errorCode: 'UPSTREAM_BLOCKED', message: 'Blocked.' }
			});
		});

		it('throws an error response without an errorCode as UNKNOWN_ERROR', async () => {
			const fetch = vi.fn().mockResolvedValue({ ok: false, status: 404, statusText: 'Not Found' });

			await expect(runLoad(fetch, '?query=error%20test')).rejects.toMatchObject({
				status: 404,
				body: { errorCode: 'UNKNOWN_ERROR' }
			});
		});

		it.each([
			['an Error', new Error('Failed to fetch')],
			['a non-Error value', 'Something went wrong']
		])('throws API_UNREACHABLE as a 502 when fetch rejects with %s', async (_label, rejection) => {
			const fetch = vi.fn().mockRejectedValue(rejection);

			await expect(runLoad(fetch, '?query=network%20error')).rejects.toMatchObject({
				status: 502,
				body: { errorCode: 'API_UNREACHABLE' }
			});
		});
	});
});
