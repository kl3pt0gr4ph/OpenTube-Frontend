import { describe, it, expect, vi } from 'vitest';
import type { CaughtError } from '@sveltejs/kit/hooks';
import { ApiError } from '#lib/api/errors.ts';
import { appErrorFor, pageError, pageStatus } from '#lib/loaders/pageError.ts';

const appError: CaughtError = {
	kind: 'app',
	error: { status: 410, message: 'Gone.', errorCode: 'ACCOUNT_TERMINATED' }
};

describe('appErrorFor', () => {
	it('keeps the errorCode of an error thrown by a loader', () => {
		expect(appErrorFor(appError)).toEqual({ errorCode: 'ACCOUNT_TERMINATED' });
	});

	it.each([
		[404, 'NOT_FOUND'],
		[405, 'UNKNOWN_ERROR'],
		[500, 'UNKNOWN_ERROR']
	])("maps SvelteKit's own %i to %s", (status, errorCode) => {
		expect(appErrorFor({ kind: 'framework', error: { status, message: 'x' } })).toEqual({
			errorCode
		});
	});

	it('logs an unknown error and returns UNKNOWN_ERROR without its message', () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const error = new TypeError('channel.tabs is undefined');

		expect(appErrorFor({ kind: 'unknown', error })).toEqual({ errorCode: 'UNKNOWN_ERROR' });
		expect(log).toHaveBeenCalledWith(error);
	});

	it('does not log errors it expected', () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});

		appErrorFor(appError);
		appErrorFor({ kind: 'framework', error: { status: 404, message: 'Not Found' } });

		expect(log).not.toHaveBeenCalled();
	});
});

const apiError = (status: number, detail?: string): ApiError =>
	new ApiError({
		status,
		errorCode: 'CONTENT_PRIVATE',
		message: 'This content is private.',
		detail
	});

/** What pageError threw. SvelteKit's HttpError isn't an Error, so toThrow can't match it. */
function thrownBy(run: () => unknown): unknown {
	try {
		run();
	} catch (thrown) {
		return thrown;
	}
	throw new Error('Expected pageError to throw');
}

describe('pageStatus', () => {
	it.each([400, 404, 451, 503, 599])('keeps %i', (status) => {
		expect(pageStatus(status)).toBe(status);
	});

	it.each([0, 200, 399, 600, Number.NaN])('maps %s to 502', (status) => {
		expect(pageStatus(status)).toBe(502);
	});
});

describe('pageError', () => {
	it('throws an HttpError carrying the status, message and errorCode', () => {
		expect(thrownBy(() => pageError(apiError(403)))).toMatchObject({
			status: 403,
			body: { status: 403, message: 'This content is private.', errorCode: 'CONTENT_PRIVATE' }
		});
	});

	it('uses 502 when the API status is outside 400–599', () => {
		const unreachable = new ApiError({
			status: 0,
			errorCode: 'API_UNREACHABLE',
			message: "The API couldn't be reached."
		});

		expect(thrownBy(() => pageError(unreachable))).toMatchObject({
			status: 502,
			body: { errorCode: 'API_UNREACHABLE' }
		});
	});

	it('includes detail when asked to', () => {
		expect(
			thrownBy(() => pageError(apiError(403, 'ParsingException: …'), { includeDetail: true }))
		).toMatchObject({ body: { detail: 'ParsingException: …' } });
	});

	it.each([
		['by default outside dev builds', {}],
		['when told not to', { includeDetail: false }]
	])('leaves detail out %s', (_label, options) => {
		const thrown = thrownBy(() => pageError(apiError(403, 'ParsingException: …'), options));

		expect(thrown).toHaveProperty('body');
		expect((thrown as { body: object }).body).not.toHaveProperty('detail');
	});

	it('has no detail to include when the API sent none', () => {
		const thrown = thrownBy(() => pageError(apiError(403), { includeDetail: true }));

		expect((thrown as { body: object }).body).not.toHaveProperty('detail');
	});

	it.each([
		['an Error', new TypeError('channel.tabs is undefined')],
		['a non-Error', 'oops']
	])('rethrows %s unchanged', (_label, original) => {
		expect(thrownBy(() => pageError(original))).toBe(original);
	});
});
