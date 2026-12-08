import { describe, it, expect, vi } from 'vitest';
import type { CaughtError } from '@sveltejs/kit/hooks';
import { appErrorFor } from '#lib/loaders/pageError.ts';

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
