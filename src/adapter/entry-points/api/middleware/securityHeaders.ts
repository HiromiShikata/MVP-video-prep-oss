import type { MiddlewareHandler } from "hono";

// API answers are JSON or a file for a download or a media element: they load nothing and embed nothing.
export const securityHeaders: MiddlewareHandler = async (c, next) => {
	await next();
	c.res.headers.set(
		"content-security-policy",
		"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
	);
	c.res.headers.set("x-content-type-options", "nosniff");
	c.res.headers.set("referrer-policy", "strict-origin-when-cross-origin");
	c.res.headers.set("strict-transport-security", "max-age=31536000");
};
