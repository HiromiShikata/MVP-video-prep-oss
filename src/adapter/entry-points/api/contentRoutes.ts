import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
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
import { streamSourceMediaContent } from "../../../domain/usecase/sourceMedia/streamSourceMediaContent";
import { streamStyleGuideReferenceVideoContent } from "../../../domain/usecase/styleGuide/streamStyleGuideReferenceVideoContent";
import { startStyleGuideReferenceVideoUpload } from "../../../domain/usecase/styleGuide/startStyleGuideReferenceVideoUpload";
import { uploadStyleGuideReferenceVideoPart } from "../../../domain/usecase/styleGuide/uploadStyleGuideReferenceVideoPart";
import { completeStyleGuideReferenceVideoUpload } from "../../../domain/usecase/styleGuide/completeStyleGuideReferenceVideoUpload";
import { abortStyleGuideReferenceVideoUpload } from "../../../domain/usecase/styleGuide/abortStyleGuideReferenceVideoUpload";
import type { DomainResult } from "../../../domain/result";
import type { UseCaseError } from "../../../domain/usecase/UseCaseError";

type ContentContext = {
	env: Env;
	get: (key: "actor") => PermissionActor | undefined;
	req: { param(name: string): string | undefined };
	json(body: unknown, status?: ContentfulStatusCode): Response;
};

type StyleGuideRuleBody = {
	status: "draft" | "confirmed";
	value: unknown;
};

type SourceMediaBody = {
	name: string;
	durationSeconds: number;
	rightsConfirmed: boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

const parseStyleGuideRuleBody = (value: unknown): StyleGuideRuleBody | null => {
	if (!isRecord(value)) return null;
	const status = value.status;
	return (status === "draft" || status === "confirmed") && "value" in value
		? { status, value: value.value }
		: null;
};

const parseSourceMediaBody = (value: unknown): SourceMediaBody | null => {
	if (!isRecord(value)) return null;
	if ("rightsConfirmed" in value && typeof value.rightsConfirmed !== "boolean")
		return null;
	return typeof value.name === "string" &&
		typeof value.durationSeconds === "number" &&
		Number.isFinite(value.durationSeconds)
		? {
				name: value.name,
				durationSeconds: value.durationSeconds,
				rightsConfirmed: value.rightsConfirmed === true,
			}
		: null;
};

const routeParam = (c: ContentContext, name: string): string => {
	const value = c.req.param(name);
	if (value === undefined) throw new Error(`Missing route parameter: ${name}`);
	return value;
};

export const contentRoutes = new Hono<{
	Bindings: Env;
	Variables: { actor: PermissionActor | undefined };
}>();
const result = <Value>(
	c: ContentContext,
	r: DomainResult<Value, UseCaseError>,
	success: ContentfulStatusCode,
) => {
	if (r.ok) return c.json(r.value, success);
	const e = r.error;
	const status =
		e.reason === "not_found"
			? 404
			: e.reason === "forbidden"
				? 403
				: e.reason === "upload_not_started" ||
						e.reason === "upload_incomplete" ||
						e.reason === "upload_already_started"
					? 409
					: e.reason === "service_failed" || e.reason === "limit_reached"
						? 502
						: 400;
	return c.json(
		e.detail
			? { error: { code: e.reason, message: e.detail } }
			: { error: { code: e.reason } },
		status,
	);
};
const deps = (c: ContentContext) => {
	const grants = { findByTenantUser: async () => c.get("actor")?.grants ?? [] };
	const tenantRepository = new D1TenantRepository(c.env.DB);
	return {
		styleGuides: new D1StyleGuideRepository(c.env.DB),
		sourceMedia: new D1SourceMediaRepository(c.env.DB),
		tenants: {
			findById: async (id: string) => {
				try {
					return await tenantRepository.findById(id);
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
			save: (tenant: Parameters<D1TenantRepository["save"]>[0]) =>
				tenantRepository.save(tenant),
		},
		grants,
		files: new R2FileStorage(c.env.MEDIA),
	};
};
const actorFor = (c: ContentContext): PermissionActor => {
	const actor = c.get("actor");
	if (!actor) throw new Error("Actor middleware did not run");
	return actor;
};
contentRoutes.use(async (c, n) => {
	if (!c.get("actor"))
		return c.json({ error: { code: "unauthenticated" } }, 401);
	return n();
});
contentRoutes.use("*", async (c, n) => {
	if (!c.get("actor"))
		return c.json({ error: { code: "unauthenticated" } }, 401);
	return n();
});
contentRoutes.get("/style-guides", async (c) =>
	(async () => {
		const r = await listStyleGuides(
			{ ...deps(c) },
			{ actor: actorFor(c), tenantId: routeParam(c, "tenantId") },
		);
		if (!r.ok) return result(c, r, 200);
		const repository = new D1StyleGuideRepository(c.env.DB);
		const items = await Promise.all(
			r.value.map(async (guide) => {
				const rules = await repository.findRules(guide.id);
				return {
					id: guide.id,
					name: guide.name,
					ruleCount: rules.length,
					draftRuleCount: rules.filter((x) => x.status === "draft").length,
					state:
						rules.length > 0 && rules.every((x) => x.status === "confirmed")
							? "confirmed"
							: "draft",
					updatedAt: guide.updatedAt,
					createdByTenantUserId: guide.createdByTenantUserId,
				};
			}),
		);
		return c.json({ items, total: items.length }, 200);
	})(),
);
contentRoutes.post("/style-guides", async (c) => {
	const body = await c.req.json<unknown>();
	if (!isRecord(body) || typeof body.name !== "string")
		return c.json({ error: { code: "invalid_input", message: "name" } }, 400);
	return result(
		c,
		await createStyleGuide(
			{ ...deps(c) },
			{
				actor: actorFor(c),
				tenantId: routeParam(c, "tenantId"),
				styleGuideId: crypto.randomUUID(),
				name: body.name,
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
				actor: actorFor(c),
				tenantId: routeParam(c, "tenantId"),
				styleGuideId: routeParam(c, "styleGuideId"),
			},
		),
		200,
	),
);
contentRoutes.get("/style-guides/:styleGuideId/rules", async (c) => {
	const g = new D1StyleGuideRepository(c.env.DB);
	const x = await g.findById(
		routeParam(c, "tenantId"),
		routeParam(c, "styleGuideId"),
	);
	if (!x) return c.json({ error: { code: "not_found" } }, 404);
	const rules = await g.findRules(x.id);
	return c.json({ items: rules, total: rules.length });
});
contentRoutes.post("/style-guides/:styleGuideId/rules", async (c) => {
	const b = parseStyleGuideRuleBody(await c.req.json<unknown>());
	if (!b)
		return c.json({ error: { code: "invalid_input", message: "rule" } }, 400);
	return result(
		c,
		await createStyleGuideRule(
			{ ...deps(c) },
			{
				actor: actorFor(c),
				tenantId: routeParam(c, "tenantId"),
				styleGuideId: routeParam(c, "styleGuideId"),
				ruleId: crypto.randomUUID(),
				status: b.status,
				value: b.value,
			},
		),
		201,
	);
});
contentRoutes.put("/style-guides/:styleGuideId/rules/:ruleId", async (c) => {
	const b = parseStyleGuideRuleBody(await c.req.json<unknown>());
	if (!b)
		return c.json({ error: { code: "invalid_input", message: "rule" } }, 400);
	return result(
		c,
		await replaceStyleGuideRule(
			{ ...deps(c) },
			{
				actor: actorFor(c),
				tenantId: routeParam(c, "tenantId"),
				styleGuideId: routeParam(c, "styleGuideId"),
				ruleId: routeParam(c, "ruleId"),
				status: b.status,
				value: b.value,
			},
		),
		200,
	);
});
contentRoutes.get("/style-guides/:styleGuideId/reference-videos", async (c) => {
	const guide = await getStyleGuide(
		{ ...deps(c) },
		{
			actor: actorFor(c),
			tenantId: routeParam(c, "tenantId"),
			styleGuideId: routeParam(c, "styleGuideId"),
		},
	);
	if (!guide.ok) return result(c, guide, 200);
	const repository = new D1StyleGuideRepository(c.env.DB);
	const videos = await repository.findReferenceVideos(guide.value.id);
	return c.json({ items: videos, total: videos.length }, 200);
});
contentRoutes.post(
	"/style-guides/:styleGuideId/reference-videos",
	async (c) => {
		const body = await c.req.json<unknown>();
		const durationSeconds = isRecord(body) ? Number(body.durationSeconds) : NaN;
		if (!Number.isFinite(durationSeconds))
			return c.json(
				{ error: { code: "invalid_input", message: "reference_video" } },
				400,
			);
		return result(
			c,
			await registerStyleGuideReferenceVideo(
				{ ...deps(c) },
				{
					actor: actorFor(c),
					tenantId: routeParam(c, "tenantId"),
					styleGuideId: routeParam(c, "styleGuideId"),
					referenceVideoId: crypto.randomUUID(),
					durationSeconds,
				},
			),
			201,
		);
	},
);
contentRoutes.post(
	"/style-guides/:styleGuideId/reference-videos/:referenceVideoId/upload-parts",
	async (c) =>
		result(
			c,
			await startStyleGuideReferenceVideoUpload(
				{ ...deps(c) },
				{
					actor: actorFor(c),
					tenantId: routeParam(c, "tenantId"),
					styleGuideId: routeParam(c, "styleGuideId"),
					referenceVideoId: routeParam(c, "referenceVideoId"),
				},
			),
			201,
		),
);
contentRoutes.put(
	"/style-guides/:styleGuideId/reference-videos/:referenceVideoId/upload-parts/:partNumber",
	async (c) =>
		result(
			c,
			await uploadStyleGuideReferenceVideoPart(
				{ ...deps(c) },
				{
					actor: actorFor(c),
					tenantId: routeParam(c, "tenantId"),
					styleGuideId: routeParam(c, "styleGuideId"),
					referenceVideoId: routeParam(c, "referenceVideoId"),
					partNumber: Number(routeParam(c, "partNumber")),
					bytes: new Uint8Array(await c.req.arrayBuffer()),
				},
			),
			200,
		),
);
contentRoutes.post(
	"/style-guides/:styleGuideId/reference-videos/:referenceVideoId/upload-parts/complete",
	async (c) =>
		result(
			c,
			await completeStyleGuideReferenceVideoUpload(
				{ ...deps(c) },
				{
					actor: actorFor(c),
					tenantId: routeParam(c, "tenantId"),
					styleGuideId: routeParam(c, "styleGuideId"),
					referenceVideoId: routeParam(c, "referenceVideoId"),
				},
			),
			200,
		),
);
contentRoutes.delete(
	"/style-guides/:styleGuideId/reference-videos/:referenceVideoId/upload-parts",
	async (c) => {
		const r = await abortStyleGuideReferenceVideoUpload(
			{ ...deps(c) },
			{
				actor: actorFor(c),
				tenantId: routeParam(c, "tenantId"),
				styleGuideId: routeParam(c, "styleGuideId"),
				referenceVideoId: routeParam(c, "referenceVideoId"),
			},
		);
		return r.ok ? c.body(null, 204) : result(c, r, 400);
	},
);
contentRoutes.get(
	"/style-guides/:styleGuideId/reference-videos/:referenceVideoId/content",
	async (c) => {
		const r = await streamStyleGuideReferenceVideoContent(
			{ ...deps(c) },
			{
				actor: actorFor(c),
				tenantId: routeParam(c, "tenantId"),
				styleGuideId: routeParam(c, "styleGuideId"),
				referenceVideoId: routeParam(c, "referenceVideoId"),
				range: c.req.header("range") ?? null,
			},
		);
		if (!r.ok)
			return c.json(
				{ error: { code: r.error.reason } },
				r.error.reason === "not_found"
					? 404
					: r.error.reason === "forbidden"
						? 403
						: 416,
			);
		const length = r.value.end - r.value.start + 1;
		const headers: Record<string, string> = {
			"Content-Length": String(length),
			"Cache-Control": "private, no-store",
			"Accept-Ranges": "bytes",
			"Content-Type": "video/mp4",
			"X-Content-Type-Options": "nosniff",
		};
		if (r.value.partial)
			headers["Content-Range"] =
				`bytes ${r.value.start}-${r.value.end}/${r.value.size}`;
		return new Response(r.value.stream, {
			status: r.value.partial ? 206 : 200,
			headers,
		});
	},
);
contentRoutes.post("/source-media", async (c) => {
	let body: unknown;
	try {
		body = await c.req.json<unknown>();
	} catch {
		return c.json(
			{ error: { code: "invalid_input", message: "source_media" } },
			400,
		);
	}
	const b = parseSourceMediaBody(body);
	if (!b)
		return c.json(
			{ error: { code: "invalid_input", message: "source_media" } },
			400,
		);
	return result(
		c,
		await registerSourceMedia(
			{ ...deps(c) },
			{
				actor: actorFor(c),
				tenantId: routeParam(c, "tenantId"),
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
	(async () => {
		const r = await listSourceMedia(
			{ ...deps(c) },
			{ actor: actorFor(c), tenantId: routeParam(c, "tenantId") },
		);
		return r.ok
			? c.json({ items: r.value, total: r.value.length }, 200)
			: result(c, r, 200);
	})(),
);
contentRoutes.get("/source-media/:sourceMediaId", async (c) =>
	result(
		c,
		await getSourceMedia(
			{ ...deps(c) },
			{
				actor: actorFor(c),
				tenantId: routeParam(c, "tenantId"),
				sourceMediaId: routeParam(c, "sourceMediaId"),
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
				actor: actorFor(c),
				tenantId: routeParam(c, "tenantId"),
				sourceMediaId: routeParam(c, "sourceMediaId"),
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
					actor: actorFor(c),
					tenantId: routeParam(c, "tenantId"),
					sourceMediaId: routeParam(c, "sourceMediaId"),
					partNumber: Number(routeParam(c, "partNumber")),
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
					actor: actorFor(c),
					tenantId: routeParam(c, "tenantId"),
					sourceMediaId: routeParam(c, "sourceMediaId"),
				},
			),
			200,
		),
);
contentRoutes.delete("/source-media/:sourceMediaId/upload-parts", async (c) => {
	const r = await abortSourceMediaUpload(
		{ ...deps(c) },
		{
			actor: actorFor(c),
			tenantId: routeParam(c, "tenantId"),
			sourceMediaId: routeParam(c, "sourceMediaId"),
		},
	);
	if (!r.ok) return result(c, r, 400);
	return c.body(null, 204);
});
contentRoutes.get("/source-media/:sourceMediaId/content", async (c) => {
	const r = await streamSourceMediaContent(
		{ ...deps(c) },
		{
			actor: actorFor(c),
			tenantId: routeParam(c, "tenantId"),
			id: routeParam(c, "sourceMediaId"),
			range: c.req.header("range") ?? null,
		},
	);
	if (!r.ok)
		return c.json(
			{ error: { code: r.error.reason } },
			r.error.reason === "not_found"
				? 404
				: r.error.reason === "forbidden"
					? 403
					: 416,
		);
	const headers: Record<string, string> = {
		"Content-Length": String(r.value.end - r.value.start + 1),
		"Cache-Control": "private, no-store",
		"Accept-Ranges": "bytes",
		"Content-Type": "video/mp4",
		"X-Content-Type-Options": "nosniff",
	};
	if (r.value.partial)
		headers["Content-Range"] =
			`bytes ${r.value.start}-${r.value.end}/${r.value.size}`;
	return new Response(r.value.stream, {
		status: r.value.partial ? 206 : 200,
		headers,
	});
});
