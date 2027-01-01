import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { PermissionActor } from "../../../domain/entity/permissionDecision";
import type { SubtitleLineInput } from "../../../domain/entity/clipSubtitle";
import type { DomainResult } from "../../../domain/result";
import type { ClipUseCaseError } from "../../../domain/usecase/clip/ClipUseCaseError";
import { getClipDashboard } from "../../../domain/usecase/clip/getClipDashboard";
import {
	uploadReferenceVideoAudioChunk,
	uploadReferenceVideoFrame,
} from "../../../domain/usecase/clip/uploadReferenceVideoAudio";
import { getTranscript } from "../../../domain/usecase/clip/getTranscript";
import { startTranscription } from "../../../domain/usecase/clip/startTranscription";
import { startClipCandidateGeneration } from "../../../domain/usecase/clip/startClipCandidateGeneration";
import {
	uploadSourceMediaAudioChunk,
	uploadSourceMediaFrame,
} from "../../../domain/usecase/clip/uploadSourceMediaAudio";
import {
	type ClipCandidateUpdate,
	getClipCandidate,
	listClipCandidates,
	updateClipCandidate,
} from "../../../domain/usecase/clip/clipCandidates";
import {
	createClipSubtitleDraft,
	getClipSubtitles,
	replaceClipSubtitles,
} from "../../../domain/usecase/clip/clipSubtitles";
import {
	listClipChecks,
	runClipChecks,
	type ClipChecksView,
} from "../../../domain/usecase/clip/clipChecks";
import { listStyleGuides } from "../../../domain/usecase/styleGuide/listStyleGuides";
import { D1TenantUserOrganizationRepository } from "../../repository/d1/D1TenantUserOrganizationRepository";
import {
	downloadExport,
	listExports,
	requestExport,
	runExport,
	type ExportClipFileInput,
} from "../../../domain/usecase/clip/exportClipFile";
import { createClipDependencies } from "../../../worker/clipDependencies";
import { isRecord } from "../../external/workersAi/workersAiRunner";
import type { WorkerEnv } from "../../../worker/env";
import { permitMediaAccess } from "../../../domain/usecase/clip/permitMediaAccess";
import { organizationIdsOfMedia } from "../../../domain/usecase/clip/mediaOrganizations";
import { attachmentContentDisposition } from "./contentDisposition";

type Variables = { actor: PermissionActor | undefined };
type RouteContext = {
	json: (body: unknown, status?: ContentfulStatusCode) => Response;
};

export const clipRoutes = new Hono<{
	Bindings: WorkerEnv;
	Variables: Variables;
}>();

const errorBody = (code: string, detail?: string) =>
	detail === undefined ? { error: { code } } : { error: { code, detail } };

const listOf = <Item>(items: readonly Item[]) => ({
	items,
	total: items.length,
});

clipRoutes.notFound((c) => c.json(errorBody("not_found"), 404));

clipRoutes.onError((_error, c) => c.json(errorBody("internal_error"), 500));

clipRoutes.use(async (c, next) => {
	if (!c.get("actor")) {
		return c.json(errorBody("unauthenticated"), 401);
	}
	return next();
});

const statusOf = (reason: ClipUseCaseError["reason"]): ContentfulStatusCode => {
	switch (reason) {
		case "not_found":
			return 404;
		case "forbidden":
			return 403;
		case "invalid_input":
			return 400;
		case "audio_incomplete":
		case "not_processable":
		case "candidate_not_adopted":
		case "subtitle_lines_missing":
		case "already_in_status":
		case "already_running":
		case "candidates_exist":
		case "style_guide_missing":
			return 409;
		case "daily_limit_reached":
			return 429;
		case "service_failed":
		case "limit_reached":
			return 502;
	}
};

/** The style guides the request's actor may view; the actor already carries its grants. */
const visibleStyleGuides = (
	env: WorkerEnv,
	actor: PermissionActor,
	tenantId: string,
) =>
	listStyleGuides(
		{
			styleGuides: createClipDependencies(env).styleGuideRecords,
			grants: {
				findByTenantUser: () => Promise.resolve(actor.grants),
			},
			tenantUserOrganizations: new D1TenantUserOrganizationRepository(env.DB),
		},
		{ actor, tenantId },
	);

const respond = <Value>(
	c: RouteContext,
	result: DomainResult<Value, ClipUseCaseError>,
	success: ContentfulStatusCode,
): Response => {
	if (result.ok) {
		return c.json(result.value, success);
	}
	const error = result.error;
	return c.json(errorBody(error.reason, error.detail), statusOf(error.reason));
};

const invalid = (c: RouteContext, detail?: string): Response =>
	c.json(errorBody("invalid_input", detail), 400);

const actorOf = (c: {
	get: (key: "actor") => PermissionActor | undefined;
}): PermissionActor => {
	const actor = c.get("actor");
	if (!actor) {
		throw new Error("Actor middleware did not run");
	}
	return actor;
};

const readJson = async (request: {
	json: () => Promise<unknown>;
}): Promise<unknown> => {
	try {
		return await request.json();
	} catch {
		return undefined;
	}
};

const parseUpdate = (value: unknown): ClipCandidateUpdate | null => {
	if (!isRecord(value)) {
		return null;
	}
	if (value.action === "adopt" || value.action === "exclude") {
		return { action: value.action };
	}
	if (
		value.action === "revise" &&
		typeof value.startSeconds === "number" &&
		typeof value.endSeconds === "number"
	) {
		return {
			action: "revise",
			startSeconds: value.startSeconds,
			endSeconds: value.endSeconds,
		};
	}
	return null;
};

const parseLines = (value: unknown): readonly SubtitleLineInput[] | null => {
	if (!isRecord(value) || !Array.isArray(value.lines)) {
		return null;
	}
	const lines: SubtitleLineInput[] = [];
	for (const line of value.lines) {
		if (
			!isRecord(line) ||
			typeof line.startMs !== "number" ||
			typeof line.endMs !== "number" ||
			typeof line.text !== "string"
		) {
			return null;
		}
		lines.push({ startMs: line.startMs, endMs: line.endMs, text: line.text });
	}
	return lines;
};

const parseExportRequest = (value: unknown): ExportClipFileInput | null => {
	if (!isRecord(value)) {
		return null;
	}
	if (
		(value.format === "srt" || value.format === "csv") &&
		Array.isArray(value.clipCandidateIds) &&
		value.clipCandidateIds.every((id) => typeof id === "string") &&
		new Set(value.clipCandidateIds).size === value.clipCandidateIds.length
	) {
		return { format: value.format, clipCandidateIds: value.clipCandidateIds };
	}
	return null;
};

const tenantIdOf = (c: {
	req: { param(name: string): string | undefined };
}): string => c.req.param("tenantId") ?? "";

const pathParam = (
	c: { req: { param(name: string): string | undefined } },
	name: string,
): string => c.req.param(name) ?? "";

clipRoutes.get("/dashboard", async (c) =>
	respond(
		c,
		await getClipDashboard(createClipDependencies(c.env), {
			actor: actorOf(c),
			tenantId: tenantIdOf(c),
		}),
		200,
	),
);

clipRoutes.post(
	"/source-media/:sourceMediaId/audio-chunks/:chunkIndex",
	async (c) => {
		const bytes = new Uint8Array(await c.req.arrayBuffer());
		const result = await uploadSourceMediaAudioChunk(
			createClipDependencies(c.env),
			{
				actor: actorOf(c),
				tenantId: tenantIdOf(c),
				sourceMediaId: pathParam(c, "sourceMediaId"),
				chunkIndex: Number(pathParam(c, "chunkIndex")),
				startMs: Number(c.req.query("startMs")),
				durationMs: Number(c.req.query("durationMs")),
				bytes,
			},
		);
		return respond(c, result, 201);
	},
);

clipRoutes.post("/source-media/:sourceMediaId/frames", async (c) => {
	const bytes = new Uint8Array(await c.req.arrayBuffer());
	const result = await uploadSourceMediaFrame(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		sourceMediaId: pathParam(c, "sourceMediaId"),
		atSeconds: Number(c.req.query("atSeconds")),
		bytes,
	});
	return respond(c, result, 201);
});

clipRoutes.post(
	"/style-guides/:styleGuideId/reference-videos/:referenceVideoId/audio-chunks/:chunkIndex",
	async (c) => {
		const deps = createClipDependencies(c.env);
		const result = await uploadReferenceVideoAudioChunk(
			{
				styleGuides: deps.styleGuideRecords,
				tenantUserOrganizations: deps.tenantUserOrganizations,
				files: deps.files,
				audioChunks: deps.audioChunks,
			},
			{
				actor: actorOf(c),
				tenantId: tenantIdOf(c),
				styleGuideId: pathParam(c, "styleGuideId"),
				referenceVideoId: pathParam(c, "referenceVideoId"),
				chunkIndex: Number(pathParam(c, "chunkIndex")),
				startMs: Number(c.req.query("startMs")),
				durationMs: Number(c.req.query("durationMs")),
				bytes: new Uint8Array(await c.req.arrayBuffer()),
			},
		);
		return respond(c, result, 201);
	},
);

clipRoutes.post(
	"/style-guides/:styleGuideId/reference-videos/:referenceVideoId/frames",
	async (c) => {
		const deps = createClipDependencies(c.env);
		const result = await uploadReferenceVideoFrame(
			{
				styleGuides: deps.styleGuideRecords,
				tenantUserOrganizations: deps.tenantUserOrganizations,
				files: deps.files,
				frames: deps.frames,
			},
			{
				actor: actorOf(c),
				tenantId: tenantIdOf(c),
				styleGuideId: pathParam(c, "styleGuideId"),
				referenceVideoId: pathParam(c, "referenceVideoId"),
				atSeconds: Number(c.req.query("atSeconds")),
				bytes: new Uint8Array(await c.req.arrayBuffer()),
			},
		);
		return respond(c, result, 201);
	},
);

clipRoutes.get("/source-media/:sourceMediaId/transcript", async (c) => {
	const result = await getTranscript(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		sourceMediaId: pathParam(c, "sourceMediaId"),
	});
	if (!result.ok) {
		return respond(c, result, 200);
	}
	return c.json(
		{
			processingState: result.value.processingState,
			segments: listOf(result.value.segments),
		},
		200,
	);
});

clipRoutes.post("/source-media/:sourceMediaId/transcript", async (c) =>
	respond(
		c,
		await startTranscription(createClipDependencies(c.env), {
			actor: actorOf(c),
			tenantId: tenantIdOf(c),
			sourceMediaId: pathParam(c, "sourceMediaId"),
		}),
		202,
	),
);

clipRoutes.post("/source-media/:sourceMediaId/clip-candidates", async (c) =>
	respond(
		c,
		await startClipCandidateGeneration(createClipDependencies(c.env), {
			actor: actorOf(c),
			tenantId: tenantIdOf(c),
			sourceMediaId: pathParam(c, "sourceMediaId"),
		}),
		202,
	),
);

clipRoutes.get("/source-media/:sourceMediaId/clip-candidates", async (c) => {
	const result = await listClipCandidates(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		sourceMediaId: pathParam(c, "sourceMediaId"),
	});
	if (!result.ok) {
		return respond(c, result, 200);
	}
	return c.json(
		{
			...listOf(result.value.candidates),
			sourceMedia: result.value.sourceMedia,
		},
		200,
	);
});

clipRoutes.get("/clip-candidates/:clipCandidateId", async (c) =>
	respond(
		c,
		await getClipCandidate(createClipDependencies(c.env), {
			actor: actorOf(c),
			tenantId: tenantIdOf(c),
			clipCandidateId: pathParam(c, "clipCandidateId"),
		}),
		200,
	),
);

clipRoutes.patch("/clip-candidates/:clipCandidateId", async (c) => {
	const update = parseUpdate(await readJson(c.req));
	if (update === null) {
		return invalid(c, "update");
	}
	return respond(
		c,
		await updateClipCandidate(createClipDependencies(c.env), {
			actor: actorOf(c),
			tenantId: tenantIdOf(c),
			clipCandidateId: pathParam(c, "clipCandidateId"),
			update,
		}),
		200,
	);
});

clipRoutes.get("/clip-candidates/:clipCandidateId/subtitles", async (c) =>
	respond(
		c,
		await getClipSubtitles(createClipDependencies(c.env), {
			actor: actorOf(c),
			tenantId: tenantIdOf(c),
			clipCandidateId: pathParam(c, "clipCandidateId"),
		}),
		200,
	),
);
clipRoutes.post("/clip-candidates/:clipCandidateId/subtitles", async (c) => {
	const result = await createClipSubtitleDraft(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		clipCandidateId: pathParam(c, "clipCandidateId"),
	});
	if (!result.ok) {
		return respond(c, result, 200);
	}
	return c.json(result.value.view, result.value.created ? 201 : 200);
});
clipRoutes.put("/clip-candidates/:clipCandidateId/subtitles", async (c) => {
	const lines = parseLines(await readJson(c.req));
	if (lines === null) {
		return invalid(c, "lines");
	}
	return respond(
		c,
		await replaceClipSubtitles(createClipDependencies(c.env), {
			actor: actorOf(c),
			tenantId: tenantIdOf(c),
			clipCandidateId: pathParam(c, "clipCandidateId"),
			lines,
		}),
		200,
	);
});
const checksBody = (view: ClipChecksView) => ({
	items: view.items,
	total: view.items.length,
	clipCandidate: view.clipCandidate,
	styleGuide: view.styleGuide,
});

clipRoutes.post("/clip-candidates/:clipCandidateId/checks", async (c) => {
	const body = await readJson(c.req);
	const styleGuideId = isRecord(body) ? body.styleGuideId : undefined;
	if (styleGuideId !== undefined && typeof styleGuideId !== "string") {
		return invalid(c, "style_guide_id");
	}
	const listed = await visibleStyleGuides(c.env, actorOf(c), tenantIdOf(c));
	if (!listed.ok) {
		return respond(c, listed, 200);
	}
	const result = await runClipChecks(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		clipCandidateId: pathParam(c, "clipCandidateId"),
		styleGuideId,
		visibleStyleGuides: listed.value,
	});
	if (!result.ok) {
		return respond(c, result, 200);
	}
	return c.json(checksBody(result.value), 200);
});
clipRoutes.get("/clip-candidates/:clipCandidateId/checks", async (c) => {
	const listed = await visibleStyleGuides(c.env, actorOf(c), tenantIdOf(c));
	const result = await listClipChecks(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		clipCandidateId: pathParam(c, "clipCandidateId"),
		visibleStyleGuides: listed.ok ? listed.value : [],
	});
	if (!result.ok) {
		return respond(c, result, 200);
	}
	return c.json(checksBody(result.value), 200);
});

clipRoutes.get("/exports", async (c) => {
	const result = await listExports(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
	});
	if (!result.ok) {
		return respond(c, result, 200);
	}
	const adoptedCandidates = [];
	for (const media of await createClipDependencies(c.env).sourceMedia.findAll(
		tenantIdOf(c),
	)) {
		const deps = createClipDependencies(c.env);
		const organizationIds = await organizationIdsOfMedia(deps, media);
		if (
			!permitMediaAccess({
				actor: actorOf(c),
				tenantId: tenantIdOf(c),
				permissionCode: "export",
				operation: "view",
				createdByTenantUserId: media.registeredByTenantUserId,
				organizationIds,
			}) ||
			!permitMediaAccess({
				actor: actorOf(c),
				tenantId: tenantIdOf(c),
				permissionCode: "media",
				operation: "view",
				createdByTenantUserId: media.registeredByTenantUserId,
				organizationIds,
			})
		)
			continue;
		for (const candidate of await deps.clipCandidates.findBySourceMedia(
			tenantIdOf(c),
			media.id,
		))
			if (candidate.status === "adopted")
				adoptedCandidates.push({
					id: candidate.id,
					title: candidate.title,
					startSeconds: candidate.startSeconds,
					endSeconds: candidate.endSeconds,
				});
	}
	return c.json({ adoptedCandidates, history: result.value }, 200);
});

clipRoutes.post("/exports", async (c) => {
	const request = parseExportRequest(await readJson(c.req));
	if (request === null) {
		return invalid(c);
	}
	return respond(
		c,
		await requestExport(createClipDependencies(c.env), {
			actor: actorOf(c),
			tenantId: tenantIdOf(c),
			exportJobId: crypto.randomUUID(),
			request,
		}),
		201,
	);
});

clipRoutes.get("/exports/:exportJobId", async (c) => {
	const result = await downloadExport(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		exportJobId: pathParam(c, "exportJobId"),
	});
	if (!result.ok) return respond(c, result, 200);
	return new Response(result.value.body, {
		status: 200,
		headers: {
			"Content-Type": result.value.contentType,
			"Content-Disposition": attachmentContentDisposition(
				result.value.fileName,
			),
		},
	});
});

clipRoutes.post("/exports/:exportJobId/run", async (c) =>
	respond(
		c,
		await runExport(createClipDependencies(c.env), {
			actor: actorOf(c),
			tenantId: tenantIdOf(c),
			exportJobId: pathParam(c, "exportJobId"),
		}),
		200,
	),
);

clipRoutes.get("/exports/:exportJobId/download", async (c) => {
	const result = await downloadExport(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		exportJobId: pathParam(c, "exportJobId"),
	});
	if (!result.ok) {
		return respond(c, result, 200);
	}
	return new Response(result.value.body, {
		status: 200,
		headers: {
			"Content-Type": result.value.contentType,
			"Content-Disposition": attachmentContentDisposition(
				result.value.fileName,
			),
		},
	});
});
