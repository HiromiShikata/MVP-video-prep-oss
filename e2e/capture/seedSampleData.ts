import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	type APIRequestContext,
	type APIResponse,
	request,
} from "@playwright/test";

// Seeds neutral sample data through the public API of the real local worker,
// so the capture command shows every screen with content. Each source file is
// made once here and only lives in a temporary directory.

export const SUPER_ADMIN = {
	email: "superadmin@example.com",
	password: "e2e-super-admin-1",
};

export const SAMPLE_OWNER = {
	email: "owner@example.com",
	password: "example-owner-pass-1",
	name: "Example Owner",
};

export type SeededData = {
	tenantId: string;
	tenantName: string;
	ownerContext: APIRequestContext;
	superAdminContext: APIRequestContext;
	inviteToken: string;
	inviteeToken: string;
	roleIds: { editor: string; reviewer: string; owner: string };
	organizationIds: { head: string; editing: string; sales: string };
	styleGuideId: string;
	referenceVideoId: string;
	sourceMediaId: string;
	clipCandidateIds: readonly string[];
	adoptedClipCandidateId: string;
};

const ffmpeg = "/usr/bin/ffmpeg";

const makeMedia = (dir: string) => {
	const video = join(dir, "sample.mp4");
	const audio = join(dir, "sample.wav");
	const frame = join(dir, "frame.png");
	execFileSync(
		ffmpeg,
		[
			"-hide_banner",
			"-loglevel",
			"error",
			"-y",
			"-f",
			"lavfi",
			"-i",
			"testsrc=size=320x180:rate=15",
			"-f",
			"lavfi",
			"-i",
			"sine=frequency=440:sample_rate=48000",
			"-t",
			"20",
			"-deadline",
			"realtime",
			"-cpu-used",
			"8",
			"-c:v",
			"libvpx-vp9",
			"-b:v",
			"200k",
			"-c:a",
			"libopus",
			"-f",
			"mp4",
			video,
		],
		{ stdio: "ignore", timeout: 240_000 },
	);
	execFileSync(
		ffmpeg,
		[
			"-hide_banner",
			"-loglevel",
			"error",
			"-y",
			"-f",
			"lavfi",
			"-i",
			"sine=frequency=440:sample_rate=16000",
			"-t",
			"20",
			"-ac",
			"1",
			audio,
		],
		{ stdio: "ignore", timeout: 120_000 },
	);
	execFileSync(
		ffmpeg,
		[
			"-hide_banner",
			"-loglevel",
			"error",
			"-y",
			"-f",
			"lavfi",
			"-i",
			"testsrc=size=320x180:rate=1",
			"-frames:v",
			"1",
			frame,
		],
		{ stdio: "ignore", timeout: 60_000 },
	);
	return {
		video: readFileSync(video),
		audio: readFileSync(audio),
		frame: readFileSync(frame),
	};
};

const check = async (response: APIResponse, step: string) => {
	if (!response.ok()) {
		throw new Error(
			`Seeding step "${step}" failed with ${response.status()}: ${await response.text()}`,
		);
	}
	return response;
};

const jsonOf = async <T>(response: APIResponse, step: string): Promise<T> =>
	(await check(response, step)).json() as Promise<T>;

const poll = async <T>(
	read: () => Promise<T>,
	done: (value: T) => boolean,
	step: string,
	timeoutMs: number,
): Promise<T> => {
	const started = Date.now();
	for (;;) {
		const value = await read();
		if (done(value)) {
			return value;
		}
		if (Date.now() - started > timeoutMs) {
			throw new Error(`Seeding step "${step}" did not finish in time`);
		}
		await new Promise((resolve) => setTimeout(resolve, 2_000));
	}
};

const uploadFile = async (
	api: APIRequestContext,
	base: string,
	bytes: Buffer,
	step: string,
) => {
	await check(await api.post(`${base}/upload-parts`, { data: {} }), step);
	await check(
		await api.put(`${base}/upload-parts/1`, {
			headers: { "content-type": "application/octet-stream" },
			data: bytes,
		}),
		step,
	);
	await check(
		await api.post(`${base}/upload-parts/complete`, { data: {} }),
		step,
	);
};

/**
 * Creates one tenant as the SuperAdmin, accepts the Owner invitation, and
 * fills the tenant with users, organizations, a role, a style guide, a
 * reference video, one source media with its transcript, clip candidates and
 * subtitles. Returns the ids the capture uses to open each screen.
 */
export const seedSampleData = async (baseURL: string): Promise<SeededData> => {
	const origin = { origin: baseURL };
	const superAdminContext = await request.newContext({
		baseURL,
		extraHTTPHeaders: origin,
	});
	await jsonOf(
		await superAdminContext.post("/api/session", {
			data: SUPER_ADMIN,
		}),
		"super admin sign in",
	);

	const tenantName = "Example Tenant";
	const tenant = await jsonOf<{
		tenant: { id: string };
		ownerInvitation: { acceptUrl: string };
	}>(
		await superAdminContext.post("/api/tenants", {
			data: {
				name: tenantName,
				sourceMediaRetentionDays: 30,
				ownerEmail: SAMPLE_OWNER.email,
			},
		}),
		"create tenant",
	);
	const tenantId = tenant.tenant.id;
	const inviteToken = new URL(
		tenant.ownerInvitation.acceptUrl,
	).searchParams.get("token");
	if (inviteToken === null) {
		throw new Error("The tenant creation returned no invitation token");
	}

	const ownerContext = await request.newContext({
		baseURL,
		extraHTTPHeaders: origin,
	});
	await jsonOf(
		await ownerContext.post("/api/invitation-acceptances", {
			data: {
				token: inviteToken,
				name: SAMPLE_OWNER.name,
				password: SAMPLE_OWNER.password,
				displayLanguage: "en",
			},
		}),
		"accept owner invitation",
	);

	const tenantPath = `/api/tenants/${tenantId}`;
	const organization = async (name: string) =>
		(
			await jsonOf<{ organization: { id: string } }>(
				await ownerContext.post(`${tenantPath}/organizations`, {
					data: { name },
				}),
				`create organization ${name}`,
			)
		).organization.id;
	const organizationIds = {
		head: await organization("Example Head Office"),
		editing: await organization("Example Editing Team"),
		sales: await organization("Example Sales Team"),
	};

	const role = async (name: string, organizationIdsForRole: string[]) =>
		(
			await jsonOf<{ role: { id: string } }>(
				await ownerContext.post(`${tenantPath}/roles`, {
					data: { name, organizationIds: organizationIdsForRole },
				}),
				`create role ${name}`,
			)
		).role.id;
	const roleIds = {
		editor: await role("Example Editor", [organizationIds.editing]),
		reviewer: await role("Example Reviewer", [organizationIds.head]),
		owner: "",
	};
	const roles = await jsonOf<{ items: { id: string; kind: string }[] }>(
		await ownerContext.get(`${tenantPath}/roles`),
		"list roles",
	);
	roleIds.owner = roles.items.find((item) => item.kind === "owner")?.id ?? "";

	const csv = [
		"email,name,displayLanguage,organizationName",
		"example.editor@example.com,Example Editor,en,Example Editing Team",
		"example.reviewer@example.com,Example Reviewer,en,Example Head Office",
		"example.sales@example.com,Example Sales Lead,en,Example Sales Team",
		"sample.taro@example.com,サンプル 太郎,ja,Example Editing Team",
		"sample.hanako@example.com,サンプル 花子,ja,Example Head Office",
	].join("\n");
	await jsonOf(
		await ownerContext.post(`${tenantPath}/user-imports`, {
			data: { kind: "users", roleId: roleIds.editor, csv },
		}),
		"import users",
	);
	const invitee = await jsonOf<{ invitation: { acceptUrl: string } }>(
		await ownerContext.post(`${tenantPath}/invitations`, {
			data: {
				email: "example.invitee@example.com",
				roleId: roleIds.reviewer,
				organizationIds: [organizationIds.head],
			},
		}),
		"invite a user",
	);
	const inviteeToken = new URL(invitee.invitation.acceptUrl).searchParams.get(
		"token",
	);
	if (inviteeToken === null) {
		throw new Error("The invitation returned no token");
	}

	const styleGuideId = (
		await jsonOf<{ id: string }>(
			await ownerContext.post(`${tenantPath}/style-guides`, {
				data: { name: "Example Style Guide" },
			}),
			"create style guide",
		)
	).id;
	const rules = [
		{ itemCode: "duration", targetSeconds: 30 },
		{ itemCode: "subtitle_position", position: "bottom" },
		{ itemCode: "subtitle_chars_per_line", maxCharsPerLine: 16 },
	];
	for (const value of rules) {
		await jsonOf(
			await ownerContext.post(
				`${tenantPath}/style-guides/${styleGuideId}/rules`,
				{
					data: { status: "confirmed", value },
				},
			),
			"create style guide rule",
		);
	}

	const media = makeMedia(
		mkdtempSync(join(tmpdir(), "stylecut-capture-media-")),
	);

	const referenceVideoId = (
		await jsonOf<{ id: string }>(
			await ownerContext.post(
				`${tenantPath}/style-guides/${styleGuideId}/reference-videos`,
				{ data: { durationSeconds: 20, contentType: "video/mp4" } },
			),
			"register reference video",
		)
	).id;
	await uploadFile(
		ownerContext,
		`${tenantPath}/style-guides/${styleGuideId}/reference-videos/${referenceVideoId}`,
		media.video,
		"upload reference video",
	);

	const sourceMediaId = (
		await jsonOf<{ id: string }>(
			await ownerContext.post(`${tenantPath}/source-media`, {
				data: {
					name: "Example recording",
					durationSeconds: 20,
					contentType: "video/mp4",
					rightsConfirmed: true,
				},
			}),
			"register source media",
		)
	).id;
	const sourcePath = `${tenantPath}/source-media/${sourceMediaId}`;
	await uploadFile(
		ownerContext,
		sourcePath,
		media.video,
		"upload source media",
	);
	await jsonOf(
		await ownerContext.post(
			`${sourcePath}/audio-chunks/0?startMs=0&durationMs=20000`,
			{
				headers: { "content-type": "application/octet-stream" },
				data: media.audio,
			},
		),
		"upload audio",
	);
	for (const atSeconds of [0, 5, 10, 15, 19]) {
		await jsonOf(
			await ownerContext.post(`${sourcePath}/frames?atSeconds=${atSeconds}`, {
				headers: { "content-type": "image/png" },
				data: media.frame,
			}),
			"upload frame",
		);
	}

	await jsonOf(
		await ownerContext.post(`${sourcePath}/transcript`, { data: {} }),
		"start transcript",
	);
	await poll(
		() =>
			ownerContext
				.get(`${sourcePath}/transcript`)
				.then(
					(r) => r.json() as Promise<{ processingState: { kind: string } }>,
				),
		(value) => value.processingState.kind === "completed",
		"transcript",
		300_000,
	);

	await jsonOf(
		await ownerContext.post(`${sourcePath}/clip-candidates`, { data: {} }),
		"start clip candidates",
	);
	const candidates = await poll(
		() =>
			ownerContext
				.get(`${sourcePath}/clip-candidates`)
				.then(
					(r) =>
						r.json() as Promise<{ items: { id: string; status: string }[] }>,
				),
		(value) => value.items.length >= 3,
		"clip candidates",
		300_000,
	);
	const clipCandidateIds = candidates.items.map((item) => item.id);
	const adoptedClipCandidateId = clipCandidateIds[0] ?? "";

	await jsonOf(
		await ownerContext.patch(
			`${tenantPath}/clip-candidates/${adoptedClipCandidateId}`,
			{ data: { action: "adopt" } },
		),
		"adopt clip candidate",
	);
	await jsonOf(
		await ownerContext.post(
			`${tenantPath}/clip-candidates/${adoptedClipCandidateId}/subtitles`,
			{ data: {} },
		),
		"create subtitle draft",
	);
	await jsonOf(
		await ownerContext.put(
			`${tenantPath}/clip-candidates/${adoptedClipCandidateId}/subtitles`,
			{
				data: {
					lines: [
						{ startMs: 0, endMs: 4000, text: "Example subtitle line one" },
						{ startMs: 4000, endMs: 8000, text: "例の字幕 二行目" },
						{ startMs: 8000, endMs: 10000, text: "Example line three" },
					],
				},
			},
		),
		"save subtitles",
	);
	await jsonOf(
		await ownerContext.post(
			`${tenantPath}/clip-candidates/${adoptedClipCandidateId}/checks`,
			{ data: { styleGuideId } },
		),
		"run clip checks",
	);
	await jsonOf(
		await ownerContext.post(`${tenantPath}/exports`, {
			data: { format: "srt", clipCandidateIds: [adoptedClipCandidateId] },
		}),
		"request subtitle export",
	);

	return {
		tenantId,
		tenantName,
		ownerContext,
		superAdminContext,
		inviteToken,
		inviteeToken,
		roleIds,
		organizationIds,
		styleGuideId,
		referenceVideoId,
		sourceMediaId,
		clipCandidateIds,
		adoptedClipCandidateId,
	};
};
