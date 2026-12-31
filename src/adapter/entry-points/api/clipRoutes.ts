import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { PermissionActor } from "../../../domain/entity/permissionDecision";
import type { SubtitleLineInput } from "../../../domain/entity/clipSubtitle";
import type { DomainResult } from "../../../domain/result";
import type { ClipUseCaseError } from "../../../domain/usecase/clip/ClipUseCaseError";
import { getClipDashboard } from "../../../domain/usecase/clip/getClipDashboard";
import { getTranscript } from "../../../domain/usecase/clip/getTranscript";
import { startTranscription } from "../../../domain/usecase/clip/startTranscription";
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
	getClipSubtitles,
	replaceClipSubtitles,
} from "../../../domain/usecase/clip/clipSubtitles";
import {
	listClipChecks,
	runClipChecks,
} from "../../../domain/usecase/clip/clipChecks";
import {
	type ExportClipFileInput,
	exportClipFile,
} from "../../../domain/usecase/clip/exportClipFile";
import { createClipDependencies } from "../../../worker/clipDependencies";

import { isRecord } from "../../external/workersAi/workersAiRunner";
import type { WorkerEnv } from "../../../worker/env";

type Variables = { actor: PermissionActor | undefined };
type JsonContext = {
	json: (body: unknown, status?: ContentfulStatusCode) => Response;
};

export const clipRoutes = new Hono<{
	Bindings: WorkerEnv;
	Variables: Variables;
}>();

clipRoutes.use(async (c, next) => {
	if (!c.get("actor")) {
		return c.json({ error: "unauthenticated" }, 401);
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
		case "already_in_status":
			return 409;
		case "service_failed":
		case "limit_reached":
			return 502;
	}
};

const respond = <Value>(
	c: JsonContext,
	result: DomainResult<Value, ClipUseCaseError>,
	success: ContentfulStatusCode,
): Response => {
	if (result.ok) {
		return c.json(result.value, success);
	}
	const error = result.error;
	return c.json(
		error.detail
			? { error: error.reason, detail: error.detail }
			: { error: error.reason },
		statusOf(error.reason),
	);
};

const invalid = (c: JsonContext, detail: string): Response =>
	c.json({ error: "invalid_input", detail }, 400);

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
	if (value.format === "srt" && typeof value.clipCandidateId === "string") {
		return { format: "srt", clipCandidateId: value.clipCandidateId };
	}
	if (value.format === "csv" && typeof value.sourceMediaId === "string") {
		return { format: "csv", sourceMediaId: value.sourceMediaId };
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

clipRoutes.get("/source-media/:sourceMediaId/transcript", async (c) =>
	respond(
		c,
		await getTranscript(createClipDependencies(c.env), {
			actor: actorOf(c),
			tenantId: tenantIdOf(c),
			sourceMediaId: pathParam(c, "sourceMediaId"),
		}),
		200,
	),
);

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

clipRoutes.get("/source-media/:sourceMediaId/clip-candidates", async (c) => {
	const result = await listClipCandidates(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		sourceMediaId: pathParam(c, "sourceMediaId"),
	});
	if (!result.ok) {
		return respond(c, result, 200);
	}
	return c.json({ items: result.value, total: result.value.length }, 200);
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

clipRoutes.post("/clip-candidates/:clipCandidateId/checks", async (c) => {
	const body = await readJson(c.req);
	if (!isRecord(body) || typeof body.styleGuideId !== "string") {
		return invalid(c, "style_guide_id");
	}
	const result = await runClipChecks(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		clipCandidateId: pathParam(c, "clipCandidateId"),
		styleGuideId: body.styleGuideId,
	});
	if (!result.ok) {
		return respond(c, result, 200);
	}
	return c.json({ items: result.value }, 200);
});

clipRoutes.get("/clip-candidates/:clipCandidateId/checks", async (c) => {
	const result = await listClipChecks(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		clipCandidateId: pathParam(c, "clipCandidateId"),
	});
	if (!result.ok) {
		return respond(c, result, 200);
	}
	return c.json({ items: result.value }, 200);
});

clipRoutes.post("/exports", async (c) => {
	const request = parseExportRequest(await readJson(c.req));
	if (request === null) {
		return invalid(c, "export");
	}
	const result = await exportClipFile(createClipDependencies(c.env), {
		actor: actorOf(c),
		tenantId: tenantIdOf(c),
		exportJobId: crypto.randomUUID(),
		request,
	});
	if (!result.ok) {
		return respond(c, result, 200);
	}
	return new Response(result.value.body, {
		status: 200,
		headers: {
			"Content-Type": result.value.contentType,
			"Content-Disposition": `attachment; filename="${result.value.fileName}"`,
		},
	});
});
