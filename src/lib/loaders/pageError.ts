import type { CaughtError } from '@sveltejs/kit/hooks';
import { ApiError, type ApiErrorCode } from '#lib/api/errors.ts';
import { error } from '@sveltejs/kit';
import { dev } from '$app/env';

export function appErrorFor(caught: CaughtError): { errorCode: ApiErrorCode } {
	switch (caught.kind) {
		case 'app':
			return { errorCode: caught.error.errorCode };
		case 'framework':
			return { errorCode: caught.error.status === 404 ? 'NOT_FOUND' : 'UNKNOWN_ERROR' };
		case 'unknown':
			console.error(caught.error);
			return { errorCode: 'UNKNOWN_ERROR' };
		case 'validation':
			return { errorCode: 'UNKNOWN_ERROR' };
	}
}

export function pageStatus(status: number): number {
	return Number.isInteger(status) && status >= 400 && status <= 599 ? status : 502;
}

export function pageError(
	err: unknown,
	{ includeDetail = dev }: { includeDetail?: boolean } = {}
): never {
	if (!(err instanceof ApiError)) throw err;

	error(pageStatus(err.status), err.message, {
		errorCode: err.errorCode,
		...(includeDetail && err.detail ? { detail: err.detail } : {})
	});
}
