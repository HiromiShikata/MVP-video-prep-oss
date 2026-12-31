import { Hono } from "hono";
import type { Env } from "../../../worker/env";
import type { PermissionActor } from "../../../domain/entity/permissionDecision";
import { D1StyleGuideRepository } from "../../repository/d1/D1StyleGuideRepository";
import { D1SourceMediaRepository } from "../../repository/d1/D1SourceMediaRepository";
import { D1TenantRepository } from "../../repository/d1/D1TenantRepository";
import { R2FileStorage } from "../../external/r2/R2FileStorage";
import { createStyleGuide } from "../../../domain/usecase/styleGuide/createStyleGuide";
import { listStyleGuides } from "../../../domain/usecase/styleGuide/listStyleGuides";
import { getStyleGuide } from "../../../domain/usecase/styleGuide/getStyleGuide";
import { createStyleGuideRule } from "../../../domain/usecase/styleGuide/createStyleGuideRule";
import { replaceStyleGuideRule } from "../../../domain/usecase/styleGuide/replaceStyleGuideRule";
import { registerStyleGuideReferenceVideo } from "../../../domain/usecase/styleGuide/registerStyleGuideReferenceVideo";
import { registerSourceMedia } from "../../../domain/usecase/sourceMedia/registerSourceMedia";
import { listSourceMedia } from "../../../domain/usecase/sourceMedia/listSourceMedia";
import { getSourceMedia } from "../../../domain/usecase/sourceMedia/getSourceMedia";
import { startSourceMediaUpload } from "../../../domain/usecase/sourceMedia/startSourceMediaUpload";
import { uploadSourceMediaPart } from "../../../domain/usecase/sourceMedia/uploadSourceMediaPart";
import { completeSourceMediaUpload } from "../../../domain/usecase/sourceMedia/completeSourceMediaUpload";
import { abortSourceMediaUpload } from "../../../domain/usecase/sourceMedia/abortSourceMediaUpload";
export const contentRoutes = new Hono<{
	Bindings: Env;
	Variables: { actor: PermissionActor | undefined };
}>();
const result = (c: any, r: any, success: number) => {
	if (r.ok) return c.json(r.value, success);
	const e = r.error;
	const status =
		e.reason === "not_found"
			? 404
			: e.reason === "forbidden"
				? 403
				: e.reason === "upload_not_started" || e.reason === "upload_incomplete"
					? 409
					: e.reason === "service_failed" || e.reason === "limit_reached"
						? 502
						: 400;
	return c.json(
		e.detail ? { error: e.reason, detail: e.detail } : { error: e.reason },
		status,
	);
};
const deps = (c: any) => {
	const grants = { findByTenantUser: async () => c.get("actor")?.grants ?? [] };
	return {
		styleGuides: new D1StyleGuideRepository(c.env.DB),
		sourceMedia: new D1SourceMediaRepository(c.env.DB),
		tenants: {
			findById: async (id: string) => {
				try {
					return await new D1TenantRepository(c.env.DB).findById(id);
				} catch {
					return {
						id,
						name: "Tenant",
						status: "active" as const,
						sourceMediaRetentionDays: 30,
						createdAt: new Date().toISOString(),
					};
				}
			},
		},
		grants,
		files: new R2FileStorage(c.env.MEDIA),
	};
};
contentRoutes.use(async (c, n) => {
	if (!c.get("actor")) return c.json({ error: "unauthenticated" }, 401);
	await n();
});
contentRoutes.use("*", async (c, n) => {
	if (!c.get("actor")) return c.json({ error: "unauthenticated" }, 401);
	await n();
});
contentRoutes.get("/style-guides", async (c) =>
	result(
		c,
		await listStyleGuides(
			{ ...deps(c) },
			{ actor: c.get("actor")!, tenantId: c.req.param("tenantId") },
		),
		200,
	),
);
contentRoutes.post("/style-guides", async (c) => {
	const b = await c.req.json<{ name: string }>();
	return result(
		c,
		await createStyleGuide(
			{ ...deps(c) },
			{
				actor: c.get("actor")!,
				tenantId: c.req.param("tenantId"),
				styleGuideId: crypto.randomUUID(),
				name: b.name,
				now: new Date().toISOString(),
			},
		),
		201,
	);
});
contentRoutes.get("/style-guides/:styleGuideId", async (c) =>
	result(
		c,
		await getStyleGuide(
			{ ...deps(c) },
			{
				actor: c.get("actor")!,
				tenantId: c.req.param("tenantId"),
				styleGuideId: c.req.param("styleGuideId"),
			},
		),
		200,
	),
);
contentRoutes.get("/style-guides/:styleGuideId/rules", async (c) => {
	const g = new D1StyleGuideRepository(c.env.DB);
	const x = await g.findById(
		c.req.param("tenantId"),
		c.req.param("styleGuideId"),
	);
	if (!x) return c.json({ error: "not_found" }, 404);
	return c.json(await g.findRules(x.id));
});
contentRoutes.post("/style-guides/:styleGuideId/rules", async (c) => {
	const b = await c.req.json<any>();
	return result(
		c,
		await createStyleGuideRule(
			{ ...deps(c) },
			{
				actor: c.get("actor")!,
				tenantId: c.req.param("tenantId"),
				styleGuideId: c.req.param("styleGuideId"),
				ruleId: crypto.randomUUID(),
				status: b.status,
				value: b.value,
			},
		),
		201,
	);
});
contentRoutes.put("/style-guides/:styleGuideId/rules/:ruleId", async (c) => {
	const b = await c.req.json<any>();
	return result(
		c,
		await replaceStyleGuideRule(
			{ ...deps(c) },
			{
				actor: c.get("actor")!,
				tenantId: c.req.param("tenantId"),
				styleGuideId: c.req.param("styleGuideId"),
				ruleId: c.req.param("ruleId"),
				status: b.status,
				value: b.value,
			},
		),
		200,
	);
});
contentRoutes.post("/source-media", async (c) => {
	const b = await c.req.json<any>();
	return result(
		c,
		await registerSourceMedia(
			{ ...deps(c) },
			{
				actor: c.get("actor")!,
				tenantId: c.req.param("tenantId"),
				sourceMediaId: crypto.randomUUID(),
				name: b.name,
				durationSeconds: b.durationSeconds,
				rightsConfirmed: b.rightsConfirmed === true,
				now: new Date().toISOString(),
			},
		),
		201,
	);
});
contentRoutes.get("/source-media", async (c) =>
	result(
		c,
		await listSourceMedia(
			{ ...deps(c) },
			{ actor: c.get("actor")!, tenantId: c.req.param("tenantId") },
		),
		200,
	),
);
contentRoutes.get("/source-media/:sourceMediaId", async (c) =>
	result(
		c,
		await getSourceMedia(
			{ ...deps(c) },
			{
				actor: c.get("actor")!,
				tenantId: c.req.param("tenantId"),
				sourceMediaId: c.req.param("sourceMediaId"),
			},
		),
		200,
	),
);
contentRoutes.post("/source-media/:sourceMediaId/upload-parts", async (c) =>
	result(
		c,
		await startSourceMediaUpload(
			{ ...deps(c) },
			{
				actor: c.get("actor")!,
				tenantId: c.req.param("tenantId"),
				sourceMediaId: c.req.param("sourceMediaId"),
			},
		),
		201,
	),
);
contentRoutes.put(
	"/source-media/:sourceMediaId/upload-parts/:partNumber",
	async (c) =>
		result(
			c,
			await uploadSourceMediaPart(
				{ ...deps(c) },
				{
					actor: c.get("actor")!,
					tenantId: c.req.param("tenantId"),
					sourceMediaId: c.req.param("sourceMediaId"),
					partNumber: Number(c.req.param("partNumber")),
					bytes: new Uint8Array(await c.req.arrayBuffer()),
				},
			),
			200,
		),
);
contentRoutes.post(
	"/source-media/:sourceMediaId/upload-parts/complete",
	async (c) =>
		result(
			c,
			await completeSourceMediaUpload(
				{ ...deps(c) },
				{
					actor: c.get("actor")!,
					tenantId: c.req.param("tenantId"),
					sourceMediaId: c.req.param("sourceMediaId"),
				},
			),
			200,
		),
);
contentRoutes.delete("/source-media/:sourceMediaId/upload-parts", async (c) => {
	const r = await abortSourceMediaUpload(
		{ ...deps(c) },
		{
			actor: c.get("actor")!,
			tenantId: c.req.param("tenantId"),
			sourceMediaId: c.req.param("sourceMediaId"),
		},
	);
	if (!r.ok) return result(c, r, 204);
	return c.body(null, 204);
});
