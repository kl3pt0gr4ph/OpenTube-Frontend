/**
 * googlevideo URLs are bound to the IP of the server that extracted them, so a
 * viewer anywhere else can only reach them through the proxy. The Shaka request
 * filter uses this for DASH requests; the muxed fallback needs it before
 * `player.load`, because Shaka plays a progressive MP4 in src= mode, where the
 * <video> element does its own fetching and request filters never run.
 */

const GOOGLEVIDEO_SUFFIX = '.googlevideo.com';

export interface ProxyUrlOptions {
	proxyBase: string;
	origin: string;
	range?: string;
}

/**
 * Returns `target` rewritten to go through the proxy, or null when it isn't a
 * googlevideo URL and should be left alone.
 */
export function toProxyUrl(target: string, options: ProxyUrlOptions): string | null {
	let upstream: URL;
	try {
		upstream = new URL(target);
	} catch {
		return null;
	}
	if (!upstream.host.endsWith(GOOGLEVIDEO_SUFFIX)) return null;

	upstream.searchParams.set('host', upstream.host);

	const { proxyBase, origin, range } = options;
	const base = new URL(proxyBase.startsWith('/') ? `${origin}${proxyBase}` : proxyBase);

	const proxied = new URL(base);
	proxied.pathname = base.pathname + upstream.pathname;
	proxied.search = upstream.search;
	if (range) proxied.searchParams.set('range', range);

	return proxied.toString();
}
