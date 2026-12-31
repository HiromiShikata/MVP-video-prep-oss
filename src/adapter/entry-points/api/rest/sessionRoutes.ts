import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { sessionAuthentication } from "../middleware/sessionAuthentication";
import { sessionCookieName, type ApiEnvironment } from "../apiEnvironment";
import { buildApiUseCases } from "../apiUseCases";
import { failureResponse, errorResponse } from "./errorResponse";
import { readOptionalString, readRequestBody } from "./requestBody";
import { userView } from "./serialize";
import { sessionLifetimeSeconds } from "../../../../domain/usecase/sessionIssue";

export const sessionRoutes = new Hono<ApiEnvironment>()
	.post("/session", async (c) => {
		const body = await readRequestBody(c.req.raw);
		const email = body === null ? undefined : readOptionalString(body, "email");
		const password =
			body === null ? undefined : readOptionalString(body, "password");
		if (email === undefined || password === undefined) {
			return errorResponse(c, 400, "invalid_request");
		}
		const result = await buildApiUseCases(c.env.DB).sessionCreate({
			email,
			password,
		});
		if (!result.ok) {
			return failureResponse(c, result.error.reason);
		}
		setCookie(c, sessionCookieName, result.value.token, {
			httpOnly: true,
			secure: true,
			sameSite: "Lax",
			path: "/",
			maxAge: sessionLifetimeSeconds,
		});
		return c.json({ user: userView(result.value.user) }, 201);
	})
	.get("/session", sessionAuthentication, (c) =>
		c.json({ user: userView(c.get("user")) }),
	)
	.delete("/session", async (c) => {
		const token = getCookie(c, sessionCookieName);
		if (token !== undefined && token !== "") {
			await buildApiUseCases(c.env.DB).sessionDelete(token);
		}
		deleteCookie(c, sessionCookieName, { path: "/", secure: true });
		return c.body(null, 204);
	});
