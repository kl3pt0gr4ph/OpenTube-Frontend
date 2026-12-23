import type { ShakaError } from './shaka';

export interface ShakaErrorDetail {
	category: number;
	code: number;
	severity: number;
	upstreamStatus?: number;
}

const BAD_HTTP_STATUS = 1001;

function upstreamStatus({ code, data }: Partial<ShakaError>): number | undefined {
	if (code !== BAD_HTTP_STATUS) return undefined;

	const headers = data?.[3] as Record<string, string> | undefined;
	const status = Number(headers?.['x-upstream-status']);
	return status || undefined;
}

export function toShakaErrorDetail(error: unknown): ShakaErrorDetail | null {
	const shakaError = error as Partial<ShakaError> | null | undefined;
	if (typeof shakaError?.category !== 'number') return null;

	return {
		category: shakaError.category,
		code: shakaError.code ?? 0,
		severity: shakaError.severity ?? 2,
		upstreamStatus: upstreamStatus(shakaError)
	};
}
