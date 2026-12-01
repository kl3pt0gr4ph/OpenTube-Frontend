/**
 * Test Suite: player/proxy.ts
 *
 * The client half of the /proxy contract: which URLs get rewritten, and how the
 * googlevideo host, path, query and range are carried to the proxy.
 */

import { describe, it, expect } from 'vitest';
import { toProxyUrl } from './proxy';

const ORIGIN = 'https://opentube.example';
const GV_HOST = 'rr3---sn-aigl6nes.googlevideo.com';
const GV_URL = `https://${GV_HOST}/videoplayback?id=abc&itag=18&sig=AJ%3D%3D`;

describe('toProxyUrl', () => {
	it('mounts a googlevideo URL under a path-only proxy base on the page origin', () => {
		const url = new URL(toProxyUrl(GV_URL, { proxyBase: '/proxy', origin: ORIGIN })!);

		expect(url.origin).toBe(ORIGIN);
		expect(url.pathname).toBe('/proxy/videoplayback');
		expect(url.searchParams.get('host')).toBe(GV_HOST);
		expect(url.searchParams.get('id')).toBe('abc');
		expect(url.searchParams.get('itag')).toBe('18');
		expect(url.searchParams.get('sig')).toBe('AJ==');
		expect(url.searchParams.has('range')).toBe(false);
	});

	it('uses an absolute proxy base as given, ignoring the page origin', () => {
		const url = new URL(
			toProxyUrl(GV_URL, { proxyBase: 'https://media.example/proxy', origin: ORIGIN })!
		);

		expect(url.origin).toBe('https://media.example');
		expect(url.pathname).toBe('/proxy/videoplayback');
		expect(url.searchParams.get('host')).toBe(GV_HOST);
	});

	it('carries a range as the range query param', () => {
		const url = new URL(
			toProxyUrl(GV_URL, { proxyBase: '/proxy', origin: ORIGIN, range: '0-740' })!
		);

		expect(url.searchParams.get('range')).toBe('0-740');
	});

	it.each([
		['a blob: manifest', 'blob:https://opentube.example/1f0c6a2e'],
		['another host', 'https://example.com/video.mp4'],
		['a lookalike host', 'https://googlevideo.com.evil.example/videoplayback'],
		['bare googlevideo.com', 'https://googlevideo.com/videoplayback'],
		['an already-proxied URL', `${ORIGIN}/proxy/videoplayback?host=${GV_HOST}`],
		['something that is not a URL', 'not a url']
	])('returns null for %s', (_label: string, target: string) => {
		expect(toProxyUrl(target, { proxyBase: '/proxy', origin: ORIGIN })).toBeNull();
	});
});
