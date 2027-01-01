import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type APIRequestContext, request as pwRequest } from "playwright";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const SET = process.env.SCENE_SET ?? "main";
const OUT = process.env.OUT_DIR ?? "verify-out";
mkdirSync(OUT, { recursive: true });
const FIXTURE = "e2e/real/fixtures/sample-20s.mp4";
const SA = { email: "superadmin@example.com", password: "acceptance-only-super-admin-password" };
const PWD = "acceptance-only-scene-password";
type Result = {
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
const results: Result[] = [];
let reqLog: string[] = [];
const S: Record<string, any> = {};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const idOf = (b: any): string | undefined =>
	b?.id ??
	(Object.values(b ?? {}).find(
		(v: any) => v && typeof v === "object" && "id" in v,
	) as any)?.id;
const tokenOf = (t: string): string | undefined =>
	/token=([A-Za-z0-9_-]+)/.exec(t)?.[1];

type Res = { status: number; body: any; text: string };
const api = async (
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

const d1 = (sql: string): any[] => {
	const raw = execFileSync(
		"pnpm",
		[
			"exec",
			"wrangler",
			"d1",
			"execute",
			"DB",
			"--local",
			"--config",
			"wrangler.e2e.toml",
			"--json",
			"--command",
			sql,
		],
		{ encoding: "utf8", maxBuffer: 20_000_000 },
	);
	const parsed = JSON.parse(raw.slice(raw.indexOf("["), raw.lastIndexOf("]") + 1));
	return parsed[0]?.results ?? [];
};

const r2List = (): string[] =>
	execFileSync("sh", ["-c", "find .wrangler/state -path '*r2*' -type f | sort"], { encoding: "utf8" })
		.split("\n")
		.filter((x) => x.length > 0);
const r2Files = (): number => r2List().length;
const r2Removed = (beforeList: string[], afterList: string[]): string[] => {
	const after = new Set(afterList);
	return beforeList.filter((f) => !after.has(f));
};

const waitFor = async (fn: () => Promise<boolean>, ms = 60_000) => {
	const t = Date.now();
	while (Date.now() - t < ms) {
		if (await fn()) return true;
		await sleep(2000);
	}
	return false;
};

const scene = async (
	crit: number,
	id: string,
	name: string,
	role: string,
	expected: string,
	fn: () => Promise<{ ok: boolean; response: string; shot?: string; note?: string }>,
) => {
	reqLog = [];
	let out: { ok: boolean; response: string; shot?: string; note?: string };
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
	writeFileSync(join(OUT, `results-${SET}.json`), JSON.stringify(results, null, 2));
	console.log(
		`[${out.ok ? "PASS" : "FAIL"}] C${crit} ${id} ${name} :: ${out.response}`,
	);
};

const wavSilence = (ms: number): Buffer => {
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

const uploadMedia = async (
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
	const created = await api(ctx, "POST", `/api/tenants/${tenant}/source-media`, body);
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
	for (let index = 0, startMs = 0; startMs < totalMs; index += 1, startMs += 60000) {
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

const mediaState = async (ctx: APIRequestContext, tenant: string, id: string) => {
	const r = await api(ctx, "GET", `/api/tenants/${tenant}/source-media/${id}`);
	return { status: r.status, text: r.text };
};

const roleBody = (perms: Array<[string, string[], string]>) =>
	perms.map(([permissionCode, operations, visibleScope]) => ({
		permissionCode,
		operations,
		visibleScope,
	}));

const roleOf = async (ownerCtx: APIRequestContext, tenant: string) => {
	const role = await api(ownerCtx, "POST", `/api/tenants/${tenant}/roles`, {
		name: "Viewer",
		permissions: roleBody([["style_guide", ["view"], "own"]]),
		organizationIds: [],
	});
	return idOf(role.body?.role) ?? idOf(role.body) ?? "";
};

async function retentionSet() {
	const sa = await pwRequest.newContext();
	const ownerA = await pwRequest.newContext();
	const anon = await pwRequest.newContext();
	await api(sa, "POST", "/api/session", SA);
	const tA = await api(sa, "POST", "/api/tenants", { name: "Tenant A", ownerEmail: "owner-a@example.com", sourceMediaRetentionDays: 90 });
	const A = `${tA.body?.tenant?.id}`;
	S.tokenOwnerA = tokenOf(tA.text);
	await api(ownerA, "POST", "/api/invitation-acceptances", { token: S.tokenOwnerA, name: "Owner A", password: PWD });
	reqLog = [];
	const viewerRole = await roleOf(ownerA, A);
	const orgSales = await api(ownerA, "POST", `/api/tenants/${A}/organizations`, { name: "Sales" });
	void orgSales;
	const invite = async (email: string) => {
		const r = await api(ownerA, "POST", `/api/tenants/${A}/invitations`, { email, roleId: viewerRole, organizationIds: [] });
		return { id: idOf(r.body?.invitation) ?? idOf(r.body), token: tokenOf(r.text) };
	};
	const invExp = await invite("expired-a@example.com");

	await scene(1, "1c", "Database holds only the hash of the owner token", "SuperAdmin (DB)", "hash, not the token", async () => {
		const rows = d1(`SELECT token_hash FROM invitations WHERE tenant_id = '${A}'`);
		const h = String(rows[0]?.token_hash ?? "");
		const ok = /^[0-9a-f]{64}$/.test(h) && h !== S.tokenOwnerA && !h.includes(S.tokenOwnerA ?? "#");
		const raw = d1(`SELECT COUNT(*) AS n FROM invitations WHERE token_hash = '${S.tokenOwnerA}' OR email = '${S.tokenOwnerA}'`);
		return {
			ok: ok && Number(raw[0]?.n) === 0,
			response: `rows=${rows.length}; stored value is 64 hex and differs from the link token: ${ok}; raw token found: ${Number(raw[0]?.n) !== 0}`,
		};
	});
	await scene(2, "2c", "Expired invitation is refused with a reason", "Anonymous", "4xx with code", async () => {
		d1(`UPDATE invitations SET expires_at = '2000-01-01T00:00:00.000Z' WHERE id = '${invExp.id}'`);
		const lk = await api(anon, "POST", "/api/invitation-lookups", { token: invExp.token });
		const acc = await api(anon, "POST", "/api/invitation-acceptances", { token: invExp.token, name: "X", password: PWD });
		return {
			ok: lk.status >= 400 && acc.status >= 400,
			response: `lookup ${lk.status} ${lk.body?.error?.code ?? ""}; accept ${acc.status} ${acc.body?.error?.code ?? ""}`,
		};
	});
	await scene(5, "5e-csv", "CSV with valid rows registers them", "Owner A", "201, users exist", async () => {
		const csv = "email,name,organizationName\nimp-ok@example.com,Imp OK,Sales\n";
		const r = await api(ownerA, "POST", `/api/tenants/${A}/user-imports`, { kind: "users", csv, roleId: viewerRole });
		const n = d1(`SELECT COUNT(*) AS n FROM users WHERE email = 'imp-ok@example.com'`);
		return { ok: r.status === 201 && Number(n[0]?.n) === 1, response: `import ${r.status}; users rows ${n[0]?.n}` };
	});
	await scene(5, "5f-csv", "CSV with one error row is refused and no row is registered", "Owner A", "4xx with rowNumber 3; 0 rows", async () => {
		const csv = "email,name,organizationName\nimp-err-ok@example.com,Fine,Sales\nnot-an-email,Bad,Sales\n";
		const r = await api(ownerA, "POST", `/api/tenants/${A}/user-imports`, { kind: "users", csv, roleId: viewerRole });
		const rows = r.body?.error?.rows ?? [];
		const n = d1(`SELECT COUNT(*) AS n FROM users WHERE email = 'imp-err-ok@example.com'`);
		return {
			ok: r.status >= 400 && r.status < 500 && rows.some((x: any) => x.rowNumber === 3) && Number(n[0]?.n) === 0,
			response: `import ${r.status}; error rows ${JSON.stringify(rows).slice(0, 160)}; valid row stored ${n[0]?.n}`,
		};
	});
	const mediaA = await uploadMedia(ownerA, A, "Clip source A", 20, true);
	await scene(7, "7c", "Media with rights confirmed is registered and uploaded; check time and registrant stored", "Owner A", "201, 200; DB row has rights_confirmed_at", async () => {
		const rows = d1(`SELECT rights_confirmed_at, registered_by_tenant_user_id FROM source_media WHERE id = '${mediaA.id}'`);
		const ok = mediaA.ok && !!rows[0]?.rights_confirmed_at && !!rows[0]?.registered_by_tenant_user_id;
		return { ok, response: `create ${mediaA.created?.status}; complete ${(mediaA as any).complete?.status}; rights time and registrant stored: ${ok}` };
	});

	const r2BeforeUpload = r2List();
	const up = await uploadMedia(ownerA, A, "Retention target", 20, true);
	const targetFiles = r2List().filter((f) => !r2BeforeUpload.includes(f));
	const keep = mediaA.id;
	const target = up.id;
	d1(`UPDATE source_media SET retention_expires_at = '2000-01-01T00:00:00.000Z' WHERE id = '${target}'`);
	const expiryAfterUpdate = d1(`SELECT retention_expires_at AS v FROM source_media WHERE id = '${target}'`)[0]?.v;
	S.expiryAfterUpdate = String(expiryAfterUpdate);
	const beforeList = r2List();
	const before = beforeList.length;
	await scene(11, "11a", "Expired media removed from D1 and R2 by the scheduled handler", "Scheduler", "row 0, every R2 file of the media removed", async () => {
		const code = execFileSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", `${BASE}/cdn-cgi/handler/scheduled?cron=0+0+*+*+*`], { encoding: "utf8" });
		await waitFor(async () => d1(`SELECT COUNT(*) AS n FROM source_media WHERE id = '${target}'`)[0]?.n === 0, 30_000);
		const rows = d1(`SELECT COUNT(*) AS n FROM source_media WHERE id = '${target}'`);
		const get = await api(ownerA, "GET", `/api/tenants/${A}/source-media/${target}`);
		const afterList = r2List();
		const after = afterList.length;
		const removed = r2Removed(beforeList, afterList);
		S.r2Removed = removed.map((f) => f.replace(/^.*\//, "")).join(", ");
		const children = ["source_media_audio_chunks", "source_media_frames", "source_media_upload_sessions", "transcript_segments", "clip_generation_windows", "clip_candidates"]
			.map((t) => `${t}=${d1(`SELECT COUNT(*) AS n FROM ${t} WHERE source_media_id = '${target}'`)[0]?.n}`).join(" ");
		S.children = children;
		return {
			note: `child rows left: ${children}`,
			ok: Number(rows[0]?.n) === 0 && get.status === 404 && after < before && targetFiles.length > 0 && targetFiles.every((f) => removed.includes(f)),
			response: `expiry set to ${S.expiryAfterUpdate}; scheduled ${code}; D1 rows ${rows[0]?.n}; GET ${get.status}; R2 files ${before} -> ${after}; media R2 files ${targetFiles.length}, removed ${targetFiles.filter((f) => removed.includes(f)).length}; removed R2 files: ${S.r2Removed}; children ${S.children}`,
		};
	});
	const neverCreated = await api(ownerA, "POST", `/api/tenants/${A}/source-media`, {
		name: "Retention never processed",
		durationSeconds: 20,
		contentType: "video/mp4",
		rightsConfirmed: true,
	});
	const neverId = idOf(neverCreated.body?.sourceMedia) ?? idOf(neverCreated.body) ?? "";
	d1(`UPDATE source_media SET retention_expires_at = '2000-01-01T00:00:00.000Z' WHERE id = '${neverId}'`);
	await scene(11, "11c", "Expired media whose processing never started is deleted by the scheduled run", "Scheduler", "create 201, row 0, GET 404", async () => {
		const code = execFileSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", `${BASE}/cdn-cgi/handler/scheduled?cron=0+0+*+*+*`], { encoding: "utf8" });
		await waitFor(async () => d1(`SELECT COUNT(*) AS n FROM source_media WHERE id = '${neverId}'`)[0]?.n === 0, 30_000);
		const rows = d1(`SELECT COUNT(*) AS n FROM source_media WHERE id = '${neverId}'`);
		const get = await api(ownerA, "GET", `/api/tenants/${A}/source-media/${neverId}`);
		return {
			note: `created ${neverCreated.status}`,
			ok: neverCreated.status === 201 && neverId !== "" && Number(rows[0]?.n) === 0 && get.status === 404,
			response: `create ${neverCreated.status}; scheduled ${code}; D1 rows ${rows[0]?.n}; GET ${get.status}`,
		};
	});
	await scene(11, "11b", "Media still within retention is kept by the scheduled handler", "Scheduler", "row 1, 200", async () => {
		const rows = d1(`SELECT COUNT(*) AS n FROM source_media WHERE id = '${keep}'`);
		const get = await api(ownerA, "GET", `/api/tenants/${A}/source-media/${keep}`);
		return { ok: Number(rows[0]?.n) === 1 && get.status === 200, response: `D1 rows ${rows[0]?.n}; GET ${get.status}` };
	});
}

async function flagOffSet() {
	const sa = await pwRequest.newContext();
	const ownerF = await pwRequest.newContext();
	await api(sa, "POST", "/api/session", SA);
	const tF = await api(sa, "POST", "/api/tenants", { name: "Tenant F", ownerEmail: "owner-flag@example.com", sourceMediaRetentionDays: 90 });
	const F = `${tF.body?.tenant?.id}`;
	await api(ownerF, "POST", "/api/invitation-acceptances", { token: tokenOf(tF.text), name: "Owner F", password: PWD });
	reqLog = [];
	const flagOff = await uploadMedia(ownerF, F, "Retention with flag off", 20, true);
	d1(`UPDATE source_media SET retention_expires_at = '2000-01-01T00:00:00.000Z' WHERE id = '${flagOff.id}'`);
	const offBefore = r2List();
	await scene(11, "11-flag-off", "Without RETENTION_DELETION_ENABLED=true, expired media is kept by the scheduled run", "Scheduler", "row 1, GET 200, no R2 file removed", async () => {
		const code = execFileSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", `${BASE}/cdn-cgi/handler/scheduled?cron=0+0+*+*+*`], { encoding: "utf8" });
		await sleep(5000);
		const rows = d1(`SELECT COUNT(*) AS n FROM source_media WHERE id = '${flagOff.id}'`);
		const get = await api(ownerF, "GET", `/api/tenants/${F}/source-media/${flagOff.id}`);
		const removed = r2Removed(offBefore, r2List());
		return { ok: Number(rows[0]?.n) === 1 && get.status === 200 && removed.length === 0, response: `scheduled ${code}; D1 rows ${rows[0]?.n}; GET ${get.status}; R2 files removed ${removed.length}` };
	});
}

async function run() {
	if (SET === "retention") await retentionSet();
	else if (SET === "flag-off") await flagOffSet();
	else throw new Error(`unknown SCENE_SET ${SET}`);
	const passed = results.filter((r) => r.result === "pass").length;
	console.log(`SUMMARY set=${SET} scenes=${results.length} pass=${passed} fail=${results.length - passed}`);
	if (passed !== results.length) process.exitCode = 1;
}

run().catch((e) => {
	console.error("runner failed", e);
	process.exit(1);
});
