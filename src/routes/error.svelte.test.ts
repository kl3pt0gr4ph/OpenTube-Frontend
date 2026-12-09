import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { page } from '$app/state';
import ErrorPage from './+error.svelte';

// The client setup mocks dev as false. A getter lets one test turn it on.
const env = vi.hoisted(() => ({ dev: false }));

vi.mock('$app/env', () => ({
	browser: true,
	building: false,
	version: 'test',
	get dev() {
		return env.dev;
	}
}));

const DETAIL = 'ParsingException: Could not get channel name';

const appError = (status: number, errorCode: string, detail?: string): App.Error => ({
	status,
	message: 'Message from the API.',
	errorCode,
	...(detail ? { detail } : {})
});

function showError(error: App.Error, routeId: string | null = null) {
	Object.assign(page, { status: error.status, error, route: { id: routeId } });
	return render(ErrorPage);
}

const reload = vi.fn();

beforeEach(() => {
	vi.stubGlobal('location', { ...window.location, reload });
});

afterEach(() => {
	env.dev = false;
	Object.assign(page, { status: 200, error: null, route: { id: null } });
});

describe('+error.svelte', () => {
	it.each([
		['/channel/[channelId]', 'Private channel'],
		['/video/[id]', 'Private video'],
		['/results', 'Private content']
	])('words the copy for the route %s', (routeId, title) => {
		showError(appError(403, 'CONTENT_PRIVATE'), routeId);

		expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
	});

	it("shows SvelteKit's 404 for an unmatched route as page not found", () => {
		showError(appError(404, 'NOT_FOUND'));

		expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
	});

	it('gives a code it has no copy for the generic card', () => {
		showError(appError(500, 'SOMETHING_NEW'));

		expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
	});

	it('names the error in the document title', () => {
		showError(appError(403, 'CONTENT_PRIVATE'), '/video/[id]');

		expect(document.title).toBe('Private video · OpenTube');
	});

	it('offers Retry when trying again could help, and reloads', async () => {
		showError(appError(503, 'UPSTREAM_BLOCKED'));

		await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

		expect(reload).toHaveBeenCalledTimes(1);
	});

	it('offers no Retry, and no empty footer, when it could not help', () => {
		const { container } = showError(appError(403, 'CONTENT_PRIVATE'));

		expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
		expect(container.querySelector('.error-card-divider')).toBeNull();
	});

	it("shows the API's detail in dev builds", () => {
		env.dev = true;
		showError(appError(502, 'UPSTREAM_CHANGED', DETAIL));

		expect(screen.getByText('502 · UPSTREAM_CHANGED')).toBeInTheDocument();
		expect(screen.getByText(DETAIL)).toBeInTheDocument();
	});

	it('hides detail outside dev builds, even if it is present', () => {
		showError(appError(502, 'UPSTREAM_CHANGED', DETAIL));

		expect(screen.queryByText(DETAIL)).not.toBeInTheDocument();
	});

	it('shows no detail block in dev when the API sent none', () => {
		env.dev = true;
		const { container } = showError(appError(502, 'UPSTREAM_CHANGED'));

		expect(container.querySelector('details')).toBeNull();
	});
});
