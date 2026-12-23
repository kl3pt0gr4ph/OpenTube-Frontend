import { describe, it, expect } from 'vitest';
import { toShakaErrorDetail } from './error';

const httpError = (headers: Record<string, string> | undefined, code = 1001) => ({
	category: 1,
	code,
	severity: 1,
	data: ['https://app/proxy/videoplayback', 403, 'Upstream responded 403', headers, 1, '']
});

describe('toShakaErrorDetail', () => {
	it('reads the status googlevideo answered with from the proxy header', () => {
		expect(toShakaErrorDetail(httpError({ 'x-upstream-status': '403' }))).toEqual({
			category: 1,
			code: 1001,
			severity: 1,
			upstreamStatus: 403
		});
	});

	it.each([
		['a 403 that did not come from googlevideo', httpError({ server: 'traefik' })],
		['an HTTP error without headers', httpError(undefined)],
		['another error code', httpError({ 'x-upstream-status': '403' }, 1002)],
		['an error without data', { category: 1, code: 1001, severity: 1 }]
	])('has no upstream status for %s', (_, error) => {
		expect(toShakaErrorDetail(error)?.upstreamStatus).toBeUndefined();
	});

	it('defaults a missing code and severity', () => {
		expect(toShakaErrorDetail({ category: 3 })).toMatchObject({ code: 0, severity: 2 });
	});

	it.each([[new Error('boom')], [null], [undefined], ['text']])(
		'returns null for %s, which is not a Shaka error',
		(error) => {
			expect(toShakaErrorDetail(error)).toBeNull();
		}
	);
});
