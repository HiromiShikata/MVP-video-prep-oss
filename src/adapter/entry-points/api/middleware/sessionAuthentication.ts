import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { sessionCookieName, type ApiEnvironment } from "../apiEnvironment";
import { buildApiUseCases } from "../apiUseCases";
import { errorResponse } from "../rest/errorResponse";

export const sessionAuthentication = createMiddleware<ApiEnvironment>(
	async (c, next) => {
		const token = getCookie(c, sessionCookieName);
		if (token === undefined || token === "") {
			return errorResponse(c, 401, "unauthenticated");
		}
		const result = await buildApiUseCases(c.env.DB).sessionGet(token);
		if (!result.ok) {
			return errorResponse(c, 401, "unauthenticated");
		}
		c.set("user", result.value.user);
		c.set("sessionToken", token);
		c.set("sessionId", result.value.session.id);
		await next();
	},
);
