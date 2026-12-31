import { Hono } from "hono";
import { sessionAuthentication } from "../middleware/sessionAuthentication";
import type { ApiEnvironment } from "../apiEnvironment";
import { buildApiUseCases } from "../apiUseCases";
import type { DisplayLanguage } from "../../../../domain/entity/user";
import { errorResponse, failureResponse } from "./errorResponse";
import { readOptionalString, readRequestBody } from "./requestBody";
import { userView } from "./serialize";

const displayLanguages: readonly string[] = ["ja", "en"];

export const profileRoutes = new Hono<ApiEnvironment>()
	.patch("/profile", sessionAuthentication, async (c) => {
		const body = await readRequestBody(c.req.raw);
		if (body === null) {
			return errorResponse(c, 400, "invalid_request");
		}
		const displayLanguageText = readOptionalString(body, "displayLanguage");
		if (
			displayLanguageText !== undefined &&
			!displayLanguages.includes(displayLanguageText)
		) {
			return errorResponse(c, 422, "validation_failed", {
				reason: "display_language_invalid",
			});
		}
		const result = await buildApiUseCases(c.env.DB).profileUpdate({
			user: c.get("user"),
			name: readOptionalString(body, "name"),
			displayLanguage: displayLanguageText as DisplayLanguage | undefined,
		});
		if (!result.ok) {
			return failureResponse(c, result.error.reason);
		}
		return c.json({ user: userView(result.value) });
	})
	.on(
		["PATCH", "PUT"],
		"/profile/password",
		sessionAuthentication,
		async (c) => {
			const body = await readRequestBody(c.req.raw);
			const currentPassword =
				body === null ? undefined : readOptionalString(body, "currentPassword");
			const newPassword =
				body === null ? undefined : readOptionalString(body, "newPassword");
			if (currentPassword === undefined || newPassword === undefined) {
				return errorResponse(c, 400, "invalid_request");
			}
			const result = await buildApiUseCases(c.env.DB).profilePasswordUpdate({
				user: c.get("user"),
				currentPassword,
				newPassword,
				currentSessionId: c.get("sessionId"),
			});
			if (!result.ok) {
				return failureResponse(c, result.error.reason);
			}
			return c.body(null, 204);
		},
	);
