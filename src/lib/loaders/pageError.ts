import type { CaughtError } from '@sveltejs/kit/hooks';
import type { ApiErrorCode } from '#lib/api/errors.ts';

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
