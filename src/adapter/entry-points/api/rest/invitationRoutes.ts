import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import type { ApiEnvironment } from "../apiEnvironment";
import { sessionCookieName } from "../apiEnvironment";
import { buildApiUseCases } from "../apiUseCases";
import { sessionLifetimeSeconds } from "../../../../domain/usecase/sessionIssue";
import { userView } from "./serialize";
import { errorResponse, failureResponse } from "./errorResponse";
import { readOptionalString, readRequestBody } from "./requestBody";

export const invitationRoutes = new Hono<ApiEnvironment>()
	.post("/invitation-lookups", async (c) => {
		const body = await readRequestBody(c.req.raw);
		const token = body === null ? undefined : readOptionalString(body, "token");
		if (token === undefined) {
			return errorResponse(c, 400, "invalid_request");
		}
		const result = await buildApiUseCases(c.env.DB).invitationGet(token);
		if (!result.ok) {
			return failureResponse(c, result.error.reason);
		}
		return c.json(result.value);
	})
	.post("/invitation-acceptances", async (c) => {
		const body = await readRequestBody(c.req.raw);
		const token = body === null ? undefined : readOptionalString(body, "token");
		const name = body === null ? undefined : readOptionalString(body, "name");
		const password =
			body === null ? undefined : readOptionalString(body, "password");
		if (token === undefined || name === undefined || password === undefined) {
			return errorResponse(c, 400, "invalid_request");
		}
		const result = await buildApiUseCases(c.env.DB).invitationAcceptanceCreate({
			token,
			name,
			password,
		});
		if (!result.ok) {
			return failureResponse(c, result.error.reason);
		}
		const summary = await buildApiUseCases(c.env.DB).sessionSummaryGet({
			user: result.value.user,
		});
		setCookie(c, sessionCookieName, result.value.token, {
			httpOnly: true,
			secure: true,
			sameSite: "Lax",
			path: "/",
			maxAge: sessionLifetimeSeconds,
		});
		return c.json(
			{ ...summary.value, user: userView(summary.value.user) },
			201,
		);
	});
