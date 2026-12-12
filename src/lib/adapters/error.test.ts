import { describe, it, expect } from 'vitest';
import { ApiError } from '#lib/api/errors.ts';
import {
	adaptError,
	adaptErrorCode,
	errorSubjectForRoute,
	GENERIC_ERROR
} from '#lib/adapters/error.ts';

const apiError = (errorCode: string, status: number = 500): ApiError =>
	new ApiError({ status, errorCode, message: 'Message from the API.' });

describe('adaptError', () => {
	it('picks the copy by errorCode, worded for what failed to load', () => {
		expect(adaptError(apiError('CONTENT_PRIVATE', 403), 'channel')).toEqual({
			errorCode: 'CONTENT_PRIVATE',
			variant: 'info',
			title: 'Private channel',
			message: 'This channel is private.',
			retryable: false
		});
	});

	it('branches on errorCode, not status', () => {
		expect(adaptError(apiError('UPSTREAM_BLOCKED', 500))).toMatchObject({
			title: 'YouTube is blocking this server',
			retryable: true
		});
		expect(adaptError(apiError('SOMETHING_NEW', 403))).toMatchObject(GENERIC_ERROR);
	});

	it.each([
		['CONTENT_UNAVAILABLE', 'info', 'Video unavailable', false],
		['CONTENT_PRIVATE', 'info', 'Private video', false],
		['AGE_RESTRICTED', 'info', 'Age-restricted video', false],
		['PAID_CONTENT', 'info', 'Members-only video', false],
		['GEO_RESTRICTED', 'info', 'Video not available here', false],
		['ACCOUNT_TERMINATED', 'info', 'Account terminated', false],
		['NO_STREAMS_AVAILABLE', 'warning', 'No playable streams', true],
		['UPSTREAM_BLOCKED', 'warning', 'YouTube is blocking this server', true],
		['UPSTREAM_UNREACHABLE', 'error', "Can't reach YouTube", true],
		['UPSTREAM_CHANGED', 'error', 'YouTube has changed', false],
		['API_UNREACHABLE', 'error', "Can't reach the server", true],
		['NOT_FOUND', 'info', 'Page not found', false],
		['VALIDATION_ERROR', 'info', 'Invalid video link', false],
		['MISSING_PARAMETER', 'info', 'Invalid video link', false]
	])('gives %s its own card', (errorCode, variant, title, retryable) => {
		expect(adaptError(apiError(errorCode), 'video')).toMatchObject({
			errorCode,
			variant,
			title,
			retryable
		});
	});

	it.each([
		['a code the frontend has never heard of', apiError('SOMETHING_NEW'), 'SOMETHING_NEW'],
		['a code with no copy of its own', apiError('EXTRACTION_ERROR'), 'EXTRACTION_ERROR'],
		['a code named like an Object property', apiError('constructor'), 'constructor'],
		['an error that is not an ApiError', new TypeError('x is undefined'), 'UNKNOWN_ERROR'],
		['a thrown non-Error', 'oops', 'UNKNOWN_ERROR']
	])('gives the generic card for %s', (_label, error, errorCode) => {
		expect(adaptError(error, 'video')).toEqual({ errorCode, ...GENERIC_ERROR });
	});
});

describe('adaptErrorCode', () => {
	it('gives the same card as adaptError, from the code alone', () => {
		expect(adaptErrorCode('CONTENT_PRIVATE', 'channel')).toEqual(
			adaptError(apiError('CONTENT_PRIVATE', 403), 'channel')
		);
	});

	it('words the copy for content when no subject is given', () => {
		expect(adaptErrorCode('CONTENT_UNAVAILABLE')).toMatchObject({
			title: 'Content unavailable'
		});
	});

	it.each(['SOMETHING_NEW', 'EXTRACTION_ERROR', 'constructor', 'UNKNOWN_ERROR'])(
		'gives the generic card for %s',
		(errorCode) => {
			expect(adaptErrorCode(errorCode)).toEqual({ errorCode, ...GENERIC_ERROR });
		}
	);
});

describe('errorSubjectForRoute', () => {
	it.each([
		['/video/[id]', 'video'],
		['/channel/[channelId]', 'channel'],
		['/results', 'content'],
		['/', 'content'],
		['/constructor', 'content'],
		[null, 'content']
	])('maps %s to %s', (routeId, subject) => {
		expect(errorSubjectForRoute(routeId)).toBe(subject);
	});
});
