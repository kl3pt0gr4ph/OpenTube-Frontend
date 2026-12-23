import type { ShakaError } from './shaka';

export interface ShakaErrorDetail {
	category: number;
	code: number;
	severity: number;
}

export function toShakaErrorDetail(error: unknown): ShakaErrorDetail | null {
	const shakaError = error as Partial<ShakaError> | null | undefined;
	if (typeof shakaError?.category !== 'number') return null;

	return {
		category: shakaError.category,
		code: shakaError.code ?? 0,
		severity: shakaError.severity ?? 2
	};
}
