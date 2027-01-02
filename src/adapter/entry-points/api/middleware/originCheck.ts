import { createMiddleware } from "hono/factory";
import type { ApiEnvironment } from "../apiEnvironment";
import { errorResponse } from "../rest/errorResponse";

const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export const originCheck = createMiddleware<ApiEnvironment>(async (c, next) => {
	if (readMethods.has(c.req.method)) {
		return next();
	}
	const origin = c.req.header("Origin");
	if (origin === undefined || origin !== new URL(c.req.url).origin) {
		return errorResponse(c, 403, "origin_not_allowed");
	}
	return next();
});
