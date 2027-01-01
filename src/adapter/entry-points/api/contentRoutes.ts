import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Env } from "../../../worker/env";
import type { PermissionActor } from "../../../domain/entity/permissionDecision";
import { D1ClipCandidateCheckRepository } from "../../repository/d1/D1ClipCandidateCheckRepository";
import { D1ClipCandidateRepository } from "../../repository/d1/D1ClipCandidateRepository";
import { D1StyleGuideRepository } from "../../repository/d1/D1StyleGuideRepository";
import { D1SourceMediaRepository } from "../../repository/d1/D1SourceMediaRepository";
import { D1TenantRepository } from "../../repository/d1/D1TenantRepository";
import { D1TenantUserOrganizationRepository } from "../../repository/d1/D1TenantUserOrganizationRepository";
import { R2FileStorage } from "../../external/r2/R2FileStorage";
import { readUploadPartBody } from "./uploadPartBody";
import {
	UPLOAD_PART_MAX_BYTES,
	uploadPartRefusal,
} from "../../../domain/entity/mediaUploadLimit";
import { createStyleGuide } from "../../../domain/usecase/styleGuide/createStyleGuide";
import { listStyleGuides } from "../../../domain/usecase/styleGuide/listStyleGuides";
import { getStyleGuide } from "../../../domain/usecase/styleGuide/getStyleGuide";
import { listStyleGuideRules } from "../../../domain/usecase/styleGuide/listStyleGuideRules";
import { listStyleGuideReferenceVideos } from "../../../domain/usecase/styleGuide/listStyleGuideReferenceVideos";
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
import type { ImageReader } from "../../../domain/usecase/adapter-interface/external/ImageReader";
import type { TranscriptionService } from "../../../domain/usecase/adapter-interface/external/TranscriptionService";
import type { VideoContentType } from "../../../domain/entity/sourceMedia";
import { createDraftRulesFromReferenceVideo } from "../../../domain/usecase/styleGuide/createDraftRulesFromReferenceVideo";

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
	contentType: "video/mp4" | "video/webm" | "video/quicktime";
};

export type ContentAiPorts = {
	imageReader: ImageReader | null;
	transcriptionService: TranscriptionService | null;
};

const videoContentTypes = [
	"video/mp4",
	"video/webm",
	"video/quicktime",
] as const;
const isVideoContentType = (value: unknown): value is VideoContentType =>
	typeof value === "string" &&
	videoContentTypes.includes(value as (typeof videoContentTypes)[number]);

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
		isVideoContentType(value.contentType) &&
		Number.isFinite(value.durationSeconds)
		? {
				name: value.name,
				durationSeconds: value.durationSeconds,
				rightsConfirmed: value.rightsConfirmed === true,
				contentType: value.contentType,
			}
		: null;
};

const routeParam = (c: ContentContext, name: string): string => {
	const value = c.req.param(name);
	if (value === undefined) throw new Error(`Missing route parameter: ${name}`);
	return value;
};

export const createContentRoutes = (ports: ContentAiPorts) => {
	const contentRoutes = new Hono<{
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
						: e.reason === "daily_limit_reached"
							? 429
							: e.reason === "service_failed" || e.reason === "limit_reached"
								? 502
								: e.reason === "part_number_out_of_range" ||
										e.reason === "part_too_large" ||
										e.reason === "total_too_large"
									? 413
									: 400;
		return c.json(
			e.detail
				? { error: { code: e.reason, message: e.detail } }
				: { error: { code: e.reason } },
			status,
		);
	};
	const deps = (c: ContentContext) => {
		const grants = {
			findByTenantUser: async () => c.get("actor")?.grants ?? [],
		};
		const tenantRepository = new D1TenantRepository(c.env.DB);
		return {
			styleGuides: new D1StyleGuideRepository(c.env.DB),
			sourceMedia: new D1SourceMediaRepository(c.env.DB),
			clipCandidates: new D1ClipCandidateRepository(c.env.DB),
			checks: new D1ClipCandidateCheckRepository(c.env.DB),
			tenants: tenantRepository,
			tenantUserOrganizations: new D1TenantUserOrganizationRepository(c.env.DB),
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
			const listResult = await listStyleGuides(
				{ ...deps(c) },
				{ actor: actorFor(c), tenantId: routeParam(c, "tenantId") },
			);
			if (!listResult.ok) return result(c, listResult, 200);
			const rulesResults = await Promise.all(
				listResult.value.map(async (styleGuide) => {
					return {
						styleGuide,
						rulesResult: await listStyleGuideRules(
							{ ...deps(c) },
							{
								actor: actorFor(c),
								tenantId: routeParam(c, "tenantId"),
								styleGuideId: styleGuide.id,
							},
						),
					};
				}),
			);
			const failedRulesResult = rulesResults.find(
				({ rulesResult }) => !rulesResult.ok,
			);
			if (failedRulesResult && !failedRulesResult.rulesResult.ok)
				return result(c, failedRulesResult.rulesResult, 200);
			const items = rulesResults.map(({ styleGuide, rulesResult }) => {
				if (!rulesResult.ok)
					throw new Error("Rules result failed after list validation");
				const rules = rulesResult.value;
				return {
					id: styleGuide.id,
					name: styleGuide.name,
					ruleCount: rules.length,
					draftRuleCount: rules.filter((rule) => rule.status === "draft")
						.length,
					state:
						rules.length > 0 &&
						rules.every((rule) => rule.status === "confirmed")
							? "confirmed"
							: "draft",
					updatedAt: styleGuide.updatedAt,
					createdByTenantUserId: styleGuide.createdByTenantUserId,
				};
			});
			return c.json(
				{
					items,
					total: items.length,
				},
				200,
			);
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
		const rulesResult = await listStyleGuideRules(
			{ ...deps(c) },
			{
				actor: actorFor(c),
				tenantId: routeParam(c, "tenantId"),
				styleGuideId: routeParam(c, "styleGuideId"),
			},
		);
		if (!rulesResult.ok) {
			return result(c, rulesResult, 200);
		}
		return c.json(
			{ items: rulesResult.value, total: rulesResult.value.length },
			200,
		);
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
	contentRoutes.get(
		"/style-guides/:styleGuideId/reference-videos",
		async (c) => {
			const guide = await listStyleGuideReferenceVideos(
				{ ...deps(c) },
				{
					actor: actorFor(c),
					tenantId: routeParam(c, "tenantId"),
					styleGuideId: routeParam(c, "styleGuideId"),
				},
			);
			if (!guide.ok) return result(c, guide, 200);
			return c.json({ items: guide.value, total: guide.value.length }, 200);
		},
	);
	contentRoutes.post(
		"/style-guides/:styleGuideId/reference-videos",
		async (c) => {
			const body = await c.req.json<unknown>();
			const durationSeconds = isRecord(body)
				? Number(body.durationSeconds)
				: NaN;
			if (
				!Number.isFinite(durationSeconds) ||
				!isRecord(body) ||
				!isVideoContentType(body.contentType)
			)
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
						contentType:
							isRecord(body) && isVideoContentType(body.contentType)
								? body.contentType
								: ("" as VideoContentType),
						fileName:
							isRecord(body) &&
							(typeof body.fileName === "string" || body.fileName === null)
								? body.fileName
								: null,
					},
				),
				201,
			);
		},
	);
	contentRoutes.post(
		"/style-guides/:styleGuideId/reference-videos/:referenceVideoId/draft-rules",
		async (c) => {
			if (ports.imageReader === null || ports.transcriptionService === null)
				return c.json({ error: { code: "service_failed" } }, 502);
			const analysis = await createDraftRulesFromReferenceVideo(
				{
					...deps(c),
					transcription: ports.transcriptionService,
					imageReader: ports.imageReader,
					files: new R2FileStorage(c.env.MEDIA),
				},
				{
					actor: actorFor(c),
					tenantId: routeParam(c, "tenantId"),
					styleGuideId: routeParam(c, "styleGuideId"),
					referenceVideoId: routeParam(c, "referenceVideoId"),
					newRuleId: () => crypto.randomUUID(),
				},
			);
			if (!analysis.ok) return result(c, analysis, 200);
			const rulesResult = await listStyleGuideRules(
				{ ...deps(c) },
				{
					actor: actorFor(c),
					tenantId: routeParam(c, "tenantId"),
					styleGuideId: routeParam(c, "styleGuideId"),
				},
			);
			if (!rulesResult.ok) return result(c, rulesResult, 200);
			return c.json(
				{ items: rulesResult.value, total: rulesResult.value.length },
				200,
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
		async (c) => {
			const partNumber = Number(routeParam(c, "partNumber"));
			const numberRefusal = uploadPartRefusal({
				partNumber,
				sizeBytes: 0,
				otherPartsBytes: 0,
			});
			if (numberRefusal) return c.json({ error: { code: numberRefusal } }, 413);
			const bytes = await readUploadPartBody(c.req.raw, UPLOAD_PART_MAX_BYTES);
			if (bytes === null)
				return c.json({ error: { code: "part_too_large" } }, 413);
			return result(
				c,
				await uploadStyleGuideReferenceVideoPart(
					{ ...deps(c) },
					{
						actor: actorFor(c),
						tenantId: routeParam(c, "tenantId"),
						styleGuideId: routeParam(c, "styleGuideId"),
						referenceVideoId: routeParam(c, "referenceVideoId"),
						partNumber,
						bytes,
					},
				),
				200,
			);
		},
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
				"Content-Type": r.value.contentType,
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
					contentType: b.contentType,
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
		async (c) => {
			const partNumber = Number(routeParam(c, "partNumber"));
			const numberRefusal = uploadPartRefusal({
				partNumber,
				sizeBytes: 0,
				otherPartsBytes: 0,
			});
			if (numberRefusal) return c.json({ error: { code: numberRefusal } }, 413);
			const bytes = await readUploadPartBody(c.req.raw, UPLOAD_PART_MAX_BYTES);
			if (bytes === null)
				return c.json({ error: { code: "part_too_large" } }, 413);
			return result(
				c,
				await uploadSourceMediaPart(
					{ ...deps(c) },
					{
						actor: actorFor(c),
						tenantId: routeParam(c, "tenantId"),
						sourceMediaId: routeParam(c, "sourceMediaId"),
						partNumber,
						bytes,
					},
				),
				200,
			);
		},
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
	contentRoutes.delete(
		"/source-media/:sourceMediaId/upload-parts",
		async (c) => {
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
		},
	);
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
			"Content-Type": r.value.contentType,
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
	return contentRoutes;
};

export const contentRoutes = createContentRoutes({
	imageReader: null,
	transcriptionService: null,
});
