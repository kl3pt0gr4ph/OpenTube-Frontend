import { describe, it, expect } from 'vitest';
import { toShakaErrorDetail } from './error';

describe('toShakaErrorDetail', () => {
	it('keeps the category, code and severity', () => {
		expect(toShakaErrorDetail({ category: 1, code: 1002, severity: 1, data: [] })).toEqual({
			category: 1,
			code: 1002,
			severity: 1
		});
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
