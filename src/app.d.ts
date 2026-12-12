import type { ApiErrorCode } from '#lib/api/errors.ts';

declare global {
	namespace App {
		interface Error {
			errorCode: ApiErrorCode;
			detail?: string;
		}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
