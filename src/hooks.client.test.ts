import { describe, it, expect } from 'vitest';
import type { NavigationEvent } from '@sveltejs/kit';
import { handleError } from './hooks.client';

describe('handleError (client)', () => {
	it('gives SvelteKit errors an errorCode', () => {
		const result = handleError({
			kind: 'framework',
			error: { status: 404, message: 'Not Found' },
			event: {} as NavigationEvent
		});

		expect(result).toEqual({ errorCode: 'NOT_FOUND' });
	});
});
