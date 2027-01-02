// Shared helpers for the acceptance scene runners.
// Used by acceptance/verify-scenes.ts (browser scenes) and
// backend/e2e/verify-backend-scenes.ts (API-only scenes).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { APIRequestContext, Page } from "playwright";

export const BASE = process.env.BASE_URL ?? "http://127.0.0.1:8787";
export const OUT = process.env.OUT_DIR ?? "verify-out";
export const SHOTS = join(OUT, "screens");
mkdirSync(SHOTS, { recursive: true });
export const FIXTURE = "e2e/real/fixtures/sample-20s.mp4";
export const SA = {
	email: "superadmin@example.com",
	password: "acceptance-only-super-admin-password",
};
export const PWD = "acceptance-only-scene-password";

export type Result = {
	crit: number;
	id: string;
	name: string;
	role: string;
	expected: string;
	result: "pass" | "fail";
	response: string;
	requests: string[];
	shot?: string;
	note?: string;
};
export type SceneOutcome = {
	ok: boolean;
	response: string;
	shot?: string;
	note?: string;
};
export const S: Record<string, any> = {};
export let reqLog: string[] = [];
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const idOf = (b: any): string | undefined =>
	b?.id ??
	(
		Object.values(b ?? {}).find(
			(v: any) => v && typeof v === "object" && "id" in v,
		) as any
	)?.id;
export const tokenOf = (t: string): string | undefined =>
	/token=([A-Za-z0-9_-]+)/.exec(t)?.[1];

export type Res = { status: number; body: any; text: string };
export const api = async (
	ctx: APIRequestContext,
	method: string,
	path: string,
	data?: unknown,
	headers?: Record<string, string>,
): Promise<Res> => {
	const r = await ctx.fetch(`${BASE}${path}`, {
		method,
		data: data as any,
		headers: { Origin: BASE, ...(headers ?? {}) },
		failOnStatusCode: false,
		maxRedirects: 0,
	});
	const text = await r.text();
	let body: any = null;
	try {
		body = JSON.parse(text);
	} catch {
		body = null;
	}
	const code = r.status() >= 300 ? ` ${body?.error?.code ?? ""}` : "";
	reqLog.push(`${method} ${path} -> ${r.status()}${code}`);
	return { status: r.status(), body, text };
};

export const waitFor = async (fn: () => Promise<boolean>, ms = 60_000) => {
	const t = Date.now();
	while (Date.now() - t < ms) {
		if (await fn()) return true;
		await sleep(2000);
	}
	return false;
};

// Creates a result recorder that writes one entry per scene to `file`.
export const makeRecorder = (file: string) => {
	const results: Result[] = [];
	const scene = async (
		crit: number,
		id: string,
		name: string,
		role: string,
		expected: string,
		fn: () => Promise<SceneOutcome>,
	) => {
		reqLog = [];
		let out: SceneOutcome;
		try {
			out = await fn();
		} catch (e) {
			out = { ok: false, response: `exception: ${String(e).slice(0, 240)}` };
		}
		results.push({
			crit,
			id,
			name,
			role,
			expected,
			result: out.ok ? "pass" : "fail",
			response: out.response,
			requests: [...reqLog],
			shot: out.shot,
			note: out.note,
		});
		writeFileSync(file, JSON.stringify(results, null, 2));
		console.log(
			`[${out.ok ? "PASS" : "FAIL"}] C${crit} ${id} ${name} :: ${out.response}`,
		);
	};
	return { results, scene };
};

export const shot = async (page: Page, name: string) => {
	await page.waitForLoadState("networkidle").catch(() => {});
	await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
	return `screens/${name}.png @ ${page.url().replace(BASE, "")}`;
};

export const uiLogin = async (page: Page, email: string, password: string) => {
	await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
	await page.getByLabel("メールアドレス").fill(email);
	await page.getByLabel("パスワード").fill(password);
	await page.getByRole("button", { name: "ログイン" }).click();
	await sleep(1500);
};

export const wavSilence = (ms: number): Buffer => {
	const samples = Math.round((ms / 1000) * 16000);
	const data = samples * 2;
	const buf = Buffer.alloc(44 + data);
	buf.write("RIFF", 0);
	buf.writeUInt32LE(36 + data, 4);
	buf.write("WAVE", 8);
	buf.write("fmt ", 12);
	buf.writeUInt32LE(16, 16);
	buf.writeUInt16LE(1, 20);
	buf.writeUInt16LE(1, 22);
	buf.writeUInt32LE(16000, 24);
	buf.writeUInt32LE(32000, 28);
	buf.writeUInt16LE(2, 32);
	buf.writeUInt16LE(16, 34);
	buf.write("data", 36);
	buf.writeUInt32LE(data, 40);
	return buf;
};

export const uploadMedia = async (
	ctx: APIRequestContext,
	tenant: string,
	name: string,
	durationSeconds: number,
	rightsConfirmed: boolean | undefined,
) => {
	const body: Record<string, unknown> = {
		name,
		durationSeconds,
		contentType: "video/mp4",
	};
	if (rightsConfirmed !== undefined) body.rightsConfirmed = rightsConfirmed;
	const created = await api(
		ctx,
		"POST",
		`/api/tenants/${tenant}/source-media`,
		body,
	);
	if (created.status !== 201) return { ok: false, created, id: "" };
	const id = idOf(created.body?.sourceMedia) ?? idOf(created.body) ?? "";
	const bytes = readFileSync(FIXTURE);
	const start = await api(
		ctx,
		"POST",
		`/api/tenants/${tenant}/source-media/${id}/upload-parts`,
		{},
	);
	const numbers: number[] = Array.isArray(start.body?.parts)
		? start.body.parts.map((p: any) => p.partNumber ?? p.number ?? 1)
		: [1];
	for (const n of numbers) {
		await api(
			ctx,
			"PUT",
			`/api/tenants/${tenant}/source-media/${id}/upload-parts/${n}`,
			bytes,
			{ "Content-Type": "application/octet-stream" },
		);
	}
	const complete = await api(
		ctx,
		"POST",
		`/api/tenants/${tenant}/source-media/${id}/upload-parts/complete`,
		{},
	);
	const totalMs = Math.round(durationSeconds * 1000);
	for (
		let index = 0, startMs = 0;
		startMs < totalMs;
		index += 1, startMs += 60000
	) {
		const durationMs = Math.min(60000, totalMs - startMs);
		await api(
			ctx,
			"POST",
			`/api/tenants/${tenant}/source-media/${id}/audio-chunks/${index}?startMs=${startMs}&durationMs=${durationMs}`,
			wavSilence(durationMs),
			{ "Content-Type": "audio/wav" },
		);
	}
	return { ok: complete.status < 300, created, id, complete };
};

export const uploadReference = async (
	ctx: APIRequestContext,
	tenant: string,
	guide: string,
	videoId: string,
	durationSeconds: number,
) => {
	const base = `/api/tenants/${tenant}/style-guides/${guide}/reference-videos/${videoId}`;
	const bytes = readFileSync(FIXTURE);
	const start = await api(ctx, "POST", `${base}/upload-parts`, {});
	const numbers: number[] = Array.isArray(start.body?.parts)
		? start.body.parts.map((p: any) => p.partNumber ?? p.number ?? 1)
		: [1];
	for (const n of numbers)
		await api(ctx, "PUT", `${base}/upload-parts/${n}`, bytes, {
			"Content-Type": "application/octet-stream",
		});
	const complete = await api(ctx, "POST", `${base}/upload-parts/complete`, {});
	const png = Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
		"base64",
	);
	const frame = await api(ctx, "POST", `${base}/frames?atSeconds=0`, png, {
		"Content-Type": "image/png",
	});
	const totalMs = Math.round(durationSeconds * 1000);
	for (
		let index = 0, startMs = 0;
		startMs < totalMs;
		index += 1, startMs += 60000
	) {
		const durationMs = Math.min(60000, totalMs - startMs);
		await api(
			ctx,
			"POST",
			`${base}/audio-chunks/${index}?startMs=${startMs}&durationMs=${durationMs}`,
			wavSilence(durationMs),
			{ "Content-Type": "audio/wav" },
		);
	}
	return { complete: complete.status, frame: frame.status };
};

export const mediaState = async (
	ctx: APIRequestContext,
	tenant: string,
	id: string,
) => {
	const r = await api(ctx, "GET", `/api/tenants/${tenant}/source-media/${id}`);
	return { status: r.status, text: r.text };
};

export const roleBody = (perms: Array<[string, string[], string]>) =>
	perms.map(([permissionCode, operations, visibleScope]) => ({
		permissionCode,
		operations,
		visibleScope,
	}));

export const ALL_SEVEN = roleBody([
	["style_guide", ["view", "create", "edit", "delete"], "tenant"],
	["media", ["view", "register", "delete"], "tenant"],
	["clip_subtitle", ["view", "edit", "check"], "tenant"],
	["export", ["view", "execute"], "tenant"],
	["user_invitation", ["view", "import", "invite", "suspend"], "tenant"],
	["role_permission", ["view", "create", "edit", "delete"], "tenant"],
	["tenant_setting", ["view", "edit"], "tenant"],
]);
export const resetLog = () => {
	reqLog = [];
};

// A setup step creates data that a later scene reads. It records no result:
// its outcome is only logged, and the scenes that read the data report any gap.
export const setupStep = async (
	_crit: number,
	id: string,
	_name: string,
	_role: string,
	_expected: string,
	fn: () => Promise<SceneOutcome>,
) => {
	const o = await fn().catch((e) => ({
		ok: false,
		response: `exception: ${String(e).slice(0, 240)}`,
	}));
	if (!o.ok)
		console.warn(`setup ${id} did not meet its expectation: ${o.response}`);
};
