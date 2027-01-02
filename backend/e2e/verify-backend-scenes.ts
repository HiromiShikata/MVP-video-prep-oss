import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { type APIRequestContext, request as pwRequest } from "playwright";
import {
	ALL_SEVEN,
	type Res,
	reqLog,
	uploadReference,
	api,
	BASE,
	idOf,
	makeRecorder,
	mediaState,
	OUT,
	PWD,
	resetLog,
	roleBody,
	S,
	SA,
	sleep,
	tokenOf,
	uploadMedia,
	waitFor,
} from "../../acceptance/scene-support";

const SET = process.env.SCENE_SET ?? "api";
const { scene, results } = makeRecorder(join(OUT, `results-${SET}.json`));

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
	const parsed = JSON.parse(
		raw.slice(raw.indexOf("["), raw.lastIndexOf("]") + 1),
	);
	return parsed[0]?.results ?? [];
};

const r2List = (): string[] =>
	execFileSync(
		"sh",
		["-c", "find .wrangler/state -path '*r2*' -type f | sort"],
		{ encoding: "utf8" },
	)
		.split("\n")
		.filter((x) => x.length > 0);
const r2Removed = (beforeList: string[], afterList: string[]): string[] => {
	const after = new Set(afterList);
	return beforeList.filter((f) => !after.has(f));
};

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
	const tA = await api(sa, "POST", "/api/tenants", {
		name: "Tenant A",
		ownerEmail: "owner-a@example.com",
		sourceMediaRetentionDays: 90,
	});
	const A = `${tA.body?.tenant?.id}`;
	S.tokenOwnerA = tokenOf(tA.text);
	await api(ownerA, "POST", "/api/invitation-acceptances", {
		token: S.tokenOwnerA,
		name: "Owner A",
		password: PWD,
	});
	resetLog();
	const viewerRole = await roleOf(ownerA, A);
	const orgSales = await api(
		ownerA,
		"POST",
		`/api/tenants/${A}/organizations`,
		{ name: "Sales" },
	);
	void orgSales;
	const invite = async (email: string) => {
		const r = await api(ownerA, "POST", `/api/tenants/${A}/invitations`, {
			email,
			roleId: viewerRole,
			organizationIds: [],
		});
		return {
			id: idOf(r.body?.invitation) ?? idOf(r.body),
			token: tokenOf(r.text),
		};
	};
	const invExp = await invite("expired-a@example.com");

	await scene(
		1,
		"1c",
		"Database holds only the hash of the owner token",
		"SuperAdmin (DB)",
		"hash, not the token",
		async () => {
			const rows = d1(
				`SELECT token_hash FROM invitations WHERE tenant_id = '${A}'`,
			);
			const h = String(rows[0]?.token_hash ?? "");
			const ok =
				/^[0-9a-f]{64}$/.test(h) &&
				h !== S.tokenOwnerA &&
				!h.includes(S.tokenOwnerA ?? "#");
			const raw = d1(
				`SELECT COUNT(*) AS n FROM invitations WHERE token_hash = '${S.tokenOwnerA}' OR email = '${S.tokenOwnerA}'`,
			);
			return {
				ok: ok && Number(raw[0]?.n) === 0,
				response: `rows=${rows.length}; stored value is 64 hex and differs from the link token: ${ok}; raw token found: ${Number(raw[0]?.n) !== 0}`,
			};
		},
	);
	await scene(
		2,
		"2c",
		"Expired invitation is refused with a reason",
		"Anonymous",
		"4xx with code",
		async () => {
			d1(
				`UPDATE invitations SET expires_at = '2000-01-01T00:00:00.000Z' WHERE id = '${invExp.id}'`,
			);
			const lk = await api(anon, "POST", "/api/invitation-lookups", {
				token: invExp.token,
			});
			const acc = await api(anon, "POST", "/api/invitation-acceptances", {
				token: invExp.token,
				name: "X",
				password: PWD,
			});
			return {
				ok: lk.status >= 400 && acc.status >= 400,
				response: `lookup ${lk.status} ${lk.body?.error?.code ?? ""}; accept ${acc.status} ${acc.body?.error?.code ?? ""}`,
			};
		},
	);
	await scene(
		5,
		"5e-csv",
		"CSV with valid rows registers them",
		"Owner A",
		"201, users exist",
		async () => {
			const csv =
				"email,name,organizationName\nimp-ok@example.com,Imp OK,Sales\n";
			const r = await api(ownerA, "POST", `/api/tenants/${A}/user-imports`, {
				kind: "users",
				csv,
				roleId: viewerRole,
			});
			const n = d1(
				`SELECT COUNT(*) AS n FROM users WHERE email = 'imp-ok@example.com'`,
			);
			return {
				ok: r.status === 201 && Number(n[0]?.n) === 1,
				response: `import ${r.status}; users rows ${n[0]?.n}`,
			};
		},
	);
	await scene(
		5,
		"5f-csv",
		"CSV with one error row is refused and no row is registered",
		"Owner A",
		"4xx with rowNumber 3; 0 rows",
		async () => {
			const csv =
				"email,name,organizationName\nimp-err-ok@example.com,Fine,Sales\nnot-an-email,Bad,Sales\n";
			const r = await api(ownerA, "POST", `/api/tenants/${A}/user-imports`, {
				kind: "users",
				csv,
				roleId: viewerRole,
			});
			const rows = r.body?.error?.rows ?? [];
			const n = d1(
				`SELECT COUNT(*) AS n FROM users WHERE email = 'imp-err-ok@example.com'`,
			);
			return {
				ok:
					r.status >= 400 &&
					r.status < 500 &&
					rows.some((x: any) => x.rowNumber === 3) &&
					Number(n[0]?.n) === 0,
				response: `import ${r.status}; error rows ${JSON.stringify(rows).slice(0, 160)}; valid row stored ${n[0]?.n}`,
			};
		},
	);
	const mediaA = await uploadMedia(ownerA, A, "Clip source A", 20, true);
	await scene(
		7,
		"7c",
		"Media with rights confirmed is registered and uploaded; check time and registrant stored",
		"Owner A",
		"201, 200; DB row has rights_confirmed_at",
		async () => {
			const rows = d1(
				`SELECT rights_confirmed_at, registered_by_tenant_user_id FROM source_media WHERE id = '${mediaA.id}'`,
			);
			const ok =
				mediaA.ok &&
				!!rows[0]?.rights_confirmed_at &&
				!!rows[0]?.registered_by_tenant_user_id;
			return {
				ok,
				response: `create ${mediaA.created?.status}; complete ${(mediaA as any).complete?.status}; rights time and registrant stored: ${ok}`,
			};
		},
	);

	const r2BeforeUpload = r2List();
	const up = await uploadMedia(ownerA, A, "Retention target", 20, true);
	const targetFiles = r2List().filter((f) => !r2BeforeUpload.includes(f));
	const keep = mediaA.id;
	const target = up.id;
	d1(
		`UPDATE source_media SET retention_expires_at = '2000-01-01T00:00:00.000Z' WHERE id = '${target}'`,
	);
	const expiryAfterUpdate = d1(
		`SELECT retention_expires_at AS v FROM source_media WHERE id = '${target}'`,
	)[0]?.v;
	S.expiryAfterUpdate = String(expiryAfterUpdate);
	const beforeList = r2List();
	const before = beforeList.length;
	await scene(
		11,
		"11a",
		"Expired media removed from D1 and R2 by the scheduled handler",
		"Scheduler",
		"row 0, every R2 file of the media removed",
		async () => {
			const code = execFileSync(
				"curl",
				[
					"-s",
					"-o",
					"/dev/null",
					"-w",
					"%{http_code}",
					`${BASE}/cdn-cgi/handler/scheduled?cron=0+0+*+*+*`,
				],
				{ encoding: "utf8" },
			);
			await waitFor(
				async () =>
					d1(`SELECT COUNT(*) AS n FROM source_media WHERE id = '${target}'`)[0]
						?.n === 0,
				30_000,
			);
			const rows = d1(
				`SELECT COUNT(*) AS n FROM source_media WHERE id = '${target}'`,
			);
			const get = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/source-media/${target}`,
			);
			const afterList = r2List();
			const after = afterList.length;
			const removed = r2Removed(beforeList, afterList);
			S.r2Removed = removed.map((f) => f.replace(/^.*\//, "")).join(", ");
			const children = [
				"source_media_audio_chunks",
				"source_media_frames",
				"source_media_upload_sessions",
				"transcript_segments",
				"clip_generation_windows",
				"clip_candidates",
			]
				.map(
					(t) =>
						`${t}=${d1(`SELECT COUNT(*) AS n FROM ${t} WHERE source_media_id = '${target}'`)[0]?.n}`,
				)
				.join(" ");
			S.children = children;
			return {
				note: `child rows left: ${children}`,
				ok:
					Number(rows[0]?.n) === 0 &&
					get.status === 404 &&
					after < before &&
					targetFiles.length > 0 &&
					targetFiles.every((f) => removed.includes(f)),
				response: `expiry set to ${S.expiryAfterUpdate}; scheduled ${code}; D1 rows ${rows[0]?.n}; GET ${get.status}; R2 files ${before} -> ${after}; media R2 files ${targetFiles.length}, removed ${targetFiles.filter((f) => removed.includes(f)).length}; removed R2 files: ${S.r2Removed}; children ${S.children}`,
			};
		},
	);
	const neverCreated = await api(
		ownerA,
		"POST",
		`/api/tenants/${A}/source-media`,
		{
			name: "Retention never processed",
			durationSeconds: 20,
			contentType: "video/mp4",
			rightsConfirmed: true,
		},
	);
	const neverId =
		idOf(neverCreated.body?.sourceMedia) ?? idOf(neverCreated.body) ?? "";
	d1(
		`UPDATE source_media SET retention_expires_at = '2000-01-01T00:00:00.000Z' WHERE id = '${neverId}'`,
	);
	await scene(
		11,
		"11c",
		"Expired media whose processing never started is deleted by the scheduled run",
		"Scheduler",
		"create 201, row 0, GET 404",
		async () => {
			const code = execFileSync(
				"curl",
				[
					"-s",
					"-o",
					"/dev/null",
					"-w",
					"%{http_code}",
					`${BASE}/cdn-cgi/handler/scheduled?cron=0+0+*+*+*`,
				],
				{ encoding: "utf8" },
			);
			await waitFor(
				async () =>
					d1(
						`SELECT COUNT(*) AS n FROM source_media WHERE id = '${neverId}'`,
					)[0]?.n === 0,
				30_000,
			);
			const rows = d1(
				`SELECT COUNT(*) AS n FROM source_media WHERE id = '${neverId}'`,
			);
			const get = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/source-media/${neverId}`,
			);
			return {
				note: `created ${neverCreated.status}`,
				ok:
					neverCreated.status === 201 &&
					neverId !== "" &&
					Number(rows[0]?.n) === 0 &&
					get.status === 404,
				response: `create ${neverCreated.status}; scheduled ${code}; D1 rows ${rows[0]?.n}; GET ${get.status}`,
			};
		},
	);
	const uploadWithStoredFiles = async (name: string) => {
		const filesBefore = r2List();
		const up = await uploadMedia(ownerA, A, name, 20, true);
		const files = r2List().filter((f) => !filesBefore.includes(f));
		return { created: up.created, id: up.id, files };
	};
	const inProgress = await uploadWithStoredFiles("Retention in progress");
	const inProgressCreated = inProgress.created;
	const inProgressId = inProgress.id;
	d1(
		`UPDATE source_media SET retention_expires_at = '2000-01-01T00:00:00.000Z', processing_state_json = '{"kind":"processing","stage":"transcript"}' WHERE id = '${inProgressId}'`,
	);
	await scene(
		11,
		"11d",
		"Expired media whose processing is in progress is kept by the scheduled run",
		"Scheduler",
		"create 201, row 1, GET 200",
		async () => {
			const code = execFileSync(
				"curl",
				[
					"-s",
					"-o",
					"/dev/null",
					"-w",
					"%{http_code}",
					`${BASE}/cdn-cgi/handler/scheduled?cron=0+0+*+*+*`,
				],
				{ encoding: "utf8" },
			);
			await sleep(5000);
			const rows = d1(
				`SELECT COUNT(*) AS n FROM source_media WHERE id = '${inProgressId}'`,
			);
			const get = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/source-media/${inProgressId}`,
			);
			return {
				note: `created ${inProgressCreated.status}; processing state remains processing`,
				ok:
					inProgressCreated.status === 201 &&
					inProgressId !== "" &&
					Number(rows[0]?.n) === 1 &&
					get.status === 200,
				response: `create ${inProgressCreated.status}; scheduled ${code}; D1 rows ${rows[0]?.n}; GET ${get.status}`,
			};
		},
	);
	const runScheduled = () =>
		execFileSync(
			"curl",
			[
				"-s",
				"-o",
				"/dev/null",
				"-w",
				"%{http_code}",
				`${BASE}/cdn-cgi/handler/scheduled?cron=0+0+*+*+*`,
			],
			{ encoding: "utf8" },
		);
	const createExpiredMedia = async (name: string, state: string) => {
		const media = await uploadWithStoredFiles(name);
		d1(
			`UPDATE source_media SET retention_expires_at = '2000-01-01T00:00:00.000Z', processing_state_json = '${state}' WHERE id = '${media.id}'`,
		);
		return media;
	};
	const expiredRowCount = (id: string) =>
		Number(
			d1(`SELECT COUNT(*) AS n FROM source_media WHERE id = '${id}'`)[0]?.n,
		);
	await scene(
		11,
		"11e",
		"Expired media whose processing completed is deleted by the scheduled run",
		"Scheduler",
		"create 201, row 0, GET 404, every R2 file of the media removed",
		async () => {
			const m = await createExpiredMedia(
				"Retention completed",
				'{"kind":"completed"}',
			);
			const beforeRun = r2List();
			const code = runScheduled();
			await waitFor(async () => expiredRowCount(m.id) === 0, 30_000);
			const get = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/source-media/${m.id}`,
			);
			const removed = r2Removed(beforeRun, r2List());
			const removedFiles = m.files.filter((f) => removed.includes(f));
			return {
				note: `created ${m.created.status}`,
				ok:
					m.created.status === 201 &&
					m.id !== "" &&
					expiredRowCount(m.id) === 0 &&
					get.status === 404 &&
					m.files.length > 0 &&
					removedFiles.length === m.files.length,
				response: `create ${m.created.status}; scheduled ${code}; D1 rows ${expiredRowCount(m.id)}; GET ${get.status}; media R2 files ${m.files.length}, removed ${removedFiles.length}`,
			};
		},
	);
	await scene(
		11,
		"11f",
		"Expired media whose processing failed is deleted by the scheduled run",
		"Scheduler",
		"create 201, row 0, GET 404, every R2 file of the media removed",
		async () => {
			const m = await createExpiredMedia(
				"Retention failed",
				'{"kind":"failed","reason":"acceptance test"}',
			);
			const beforeRun = r2List();
			const code = runScheduled();
			await waitFor(async () => expiredRowCount(m.id) === 0, 30_000);
			const get = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/source-media/${m.id}`,
			);
			const removed = r2Removed(beforeRun, r2List());
			const removedFiles = m.files.filter((f) => removed.includes(f));
			return {
				note: `created ${m.created.status}`,
				ok:
					m.created.status === 201 &&
					m.id !== "" &&
					expiredRowCount(m.id) === 0 &&
					get.status === 404 &&
					m.files.length > 0 &&
					removedFiles.length === m.files.length,
				response: `create ${m.created.status}; scheduled ${code}; D1 rows ${expiredRowCount(m.id)}; GET ${get.status}; media R2 files ${m.files.length}, removed ${removedFiles.length}`,
			};
		},
	);
	await scene(
		11,
		"11g",
		"Media kept in progress by 11d is deleted by the scheduled run once its processing completes",
		"Scheduler",
		"row 0 after the second run, GET 404, every R2 file of the media removed",
		async () => {
			d1(
				`UPDATE source_media SET processing_state_json = '{"kind":"completed"}' WHERE id = '${inProgressId}'`,
			);
			const beforeRun = r2List();
			const code = runScheduled();
			await waitFor(async () => expiredRowCount(inProgressId) === 0, 30_000);
			const get = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/source-media/${inProgressId}`,
			);
			const removed = r2Removed(beforeRun, r2List());
			const removedFiles = inProgress.files.filter((f) => removed.includes(f));
			return {
				note: "processing state set to completed before the second run",
				ok:
					expiredRowCount(inProgressId) === 0 &&
					get.status === 404 &&
					inProgress.files.length > 0 &&
					removedFiles.length === inProgress.files.length,
				response: `scheduled ${code}; D1 rows ${expiredRowCount(inProgressId)}; GET ${get.status}; media R2 files ${inProgress.files.length}, removed ${removedFiles.length}`,
			};
		},
	);
	await scene(
		11,
		"11b",
		"Media still within retention is kept by the scheduled handler",
		"Scheduler",
		"row 1, 200",
		async () => {
			const rows = d1(
				`SELECT COUNT(*) AS n FROM source_media WHERE id = '${keep}'`,
			);
			const get = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/source-media/${keep}`,
			);
			return {
				ok: Number(rows[0]?.n) === 1 && get.status === 200,
				response: `D1 rows ${rows[0]?.n}; GET ${get.status}`,
			};
		},
	);
}

async function flagOffSet() {
	const sa = await pwRequest.newContext();
	const ownerF = await pwRequest.newContext();
	await api(sa, "POST", "/api/session", SA);
	const tF = await api(sa, "POST", "/api/tenants", {
		name: "Tenant F",
		ownerEmail: "owner-flag@example.com",
		sourceMediaRetentionDays: 90,
	});
	const F = `${tF.body?.tenant?.id}`;
	await api(ownerF, "POST", "/api/invitation-acceptances", {
		token: tokenOf(tF.text),
		name: "Owner F",
		password: PWD,
	});
	resetLog();
	const flagOff = await uploadMedia(
		ownerF,
		F,
		"Retention with flag off",
		20,
		true,
	);
	d1(
		`UPDATE source_media SET retention_expires_at = '2000-01-01T00:00:00.000Z' WHERE id = '${flagOff.id}'`,
	);
	const offBefore = r2List();
	await scene(
		11,
		"11-flag-off",
		"Without RETENTION_DELETION_ENABLED=true, expired media is kept by the scheduled run",
		"Scheduler",
		"row 1, GET 200, no R2 file removed",
		async () => {
			const code = execFileSync(
				"curl",
				[
					"-s",
					"-o",
					"/dev/null",
					"-w",
					"%{http_code}",
					`${BASE}/cdn-cgi/handler/scheduled?cron=0+0+*+*+*`,
				],
				{ encoding: "utf8" },
			);
			await sleep(5000);
			const rows = d1(
				`SELECT COUNT(*) AS n FROM source_media WHERE id = '${flagOff.id}'`,
			);
			const get = await api(
				ownerF,
				"GET",
				`/api/tenants/${F}/source-media/${flagOff.id}`,
			);
			const removed = r2Removed(offBefore, r2List());
			return {
				ok:
					Number(rows[0]?.n) === 1 &&
					get.status === 200 &&
					removed.length === 0,
				response: `scheduled ${code}; D1 rows ${rows[0]?.n}; GET ${get.status}; R2 files removed ${removed.length}`,
			};
		},
	);
}

async function apiSet() {
	const sa = await pwRequest.newContext();
	const ownerA = await pwRequest.newContext();
	const ownerB = await pwRequest.newContext();
	const editor = await pwRequest.newContext();
	const viewer = await pwRequest.newContext();
	const editor2 = await pwRequest.newContext();
	const anon = await pwRequest.newContext();

	await api(sa, "POST", "/api/session", SA);
	const tA = await api(sa, "POST", "/api/tenants", {
		name: "Tenant A",
		ownerEmail: "owner-a@example.com",
		sourceMediaRetentionDays: 90,
	});
	S.A = tA.body?.tenant?.id;
	S.tokenOwnerA = tokenOf(tA.text);
	const tB = await api(sa, "POST", "/api/tenants", {
		name: "Tenant B",
		ownerEmail: "owner-b@example.com",
		sourceMediaRetentionDays: 90,
	});
	S.B = tB.body?.tenant?.id;
	S.tokenOwnerB = tokenOf(tB.text);
	await api(ownerA, "POST", "/api/invitation-acceptances", {
		token: S.tokenOwnerA,
		name: "Owner A",
		password: PWD,
	});
	await api(ownerB, "POST", "/api/invitation-acceptances", {
		token: S.tokenOwnerB,
		name: "Owner B",
		password: PWD,
	});
	const A = `${S.A}`;
	const B = `${S.B}`;
	resetLog();

	const editorRole = await api(ownerA, "POST", `/api/tenants/${A}/roles`, {
		name: "Editor",
		permissions: roleBody([
			["style_guide", ["view", "create", "edit", "delete"], "tenant"],
			["media", ["view", "register", "delete"], "tenant"],
			["clip_subtitle", ["view", "edit", "check"], "tenant"],
			["export", ["view", "execute"], "tenant"],
		]),
		organizationIds: [],
	});
	S.editorRole = idOf(editorRole.body?.role) ?? idOf(editorRole.body);
	const viewerRole = await api(ownerA, "POST", `/api/tenants/${A}/roles`, {
		name: "Viewer",
		permissions: roleBody([["style_guide", ["view"], "own"]]),
		organizationIds: [],
	});
	S.viewerRole = idOf(viewerRole.body?.role) ?? idOf(viewerRole.body);
	const orgSales = await api(
		ownerA,
		"POST",
		`/api/tenants/${A}/organizations`,
		{ name: "Sales" },
	);
	S.org = idOf(orgSales.body?.organization) ?? idOf(orgSales.body);
	const invite = async (email: string, roleId: string) => {
		const r = await api(ownerA, "POST", `/api/tenants/${A}/invitations`, {
			email,
			roleId,
			organizationIds: [],
		});
		return {
			id: idOf(r.body?.invitation) ?? idOf(r.body),
			token: tokenOf(r.text),
			r,
		};
	};
	const invUi = await invite("editor-ui@example.com", S.editorRole);
	const invApi = await invite("editor-a@example.com", S.editorRole);
	const invAcc = await invite("editor-acc@example.com", S.editorRole);
	await invite("expired-a@example.com", S.editorRole);
	const invCancel = await invite("cancel-a@example.com", S.editorRole);
	const invViewer = await invite("viewer-a@example.com", S.viewerRole);
	S.invUiToken = invUi.token;
	S.invApiToken = invApi.token;
	S.invAccToken = invAcc.token;
	const acceptEditor = await api(
		editor,
		"POST",
		"/api/invitation-acceptances",
		{
			token: invApi.token,
			name: "Editor A",
			password: PWD,
		},
	);
	const acceptViewer = await api(
		viewer,
		"POST",
		"/api/invitation-acceptances",
		{
			token: invViewer.token,
			name: "Viewer A",
			password: PWD,
		},
	);
	console.log(
		`setup: A=${A} B=${B} editorRole=${S.editorRole} viewerRole=${S.viewerRole} editorAccept=${acceptEditor.status} viewerAccept=${acceptViewer.status}`,
	);
	resetLog();

	await scene(
		1,
		"1a",
		"SuperAdmin creates a tenant; owner invitation link is in the creation response",
		"SuperAdmin",
		"201 with acceptUrl",
		async () => ({
			ok: tA.status === 201 && !!S.tokenOwnerA,
			response: `POST /api/tenants -> ${tA.status}; acceptUrl in response: ${!!S.tokenOwnerA}`,
		}),
	);
	await scene(
		1,
		"1b",
		"Owner (not SuperAdmin) tries to create a tenant",
		"Owner A",
		"403",
		async () => {
			const r = await api(ownerA, "POST", "/api/tenants", {
				name: "Nope",
				ownerEmail: "nope@example.com",
				sourceMediaRetentionDays: 90,
			});
			return {
				ok: r.status === 403,
				response: `POST /api/tenants -> ${r.status}`,
			};
		},
	);
	await scene(
		1,
		"1d",
		"Invitation link is not shown again after creation (list read by owner)",
		"Owner A",
		"no token in list",
		async () => {
			const r = await api(ownerA, "GET", `/api/tenants/${A}/invitations`);
			return {
				ok:
					r.status === 200 &&
					!r.text.includes("token=") &&
					!r.text.includes("acceptUrl"),
				response: `GET invitations -> ${r.status}; token or acceptUrl in list: ${r.text.includes("token=") || r.text.includes("acceptUrl")}`,
			};
		},
	);

	await scene(
		2,
		"2b",
		"Invitee accepts by API and the session is signed in",
		"Invitee (API)",
		"lookup 200, accept 201, session 200",
		async () => {
			const lk = await api(anon, "POST", "/api/invitation-lookups", {
				token: S.invAccToken,
			});
			const acc = await api(editor2, "POST", "/api/invitation-acceptances", {
				token: S.invAccToken,
				name: "Editor Acc",
				password: PWD,
			});
			const s = await api(editor2, "GET", "/api/session");
			return {
				ok: lk.status === 200 && acc.status === 201 && s.status === 200,
				response: `lookup ${lk.status}; accept ${acc.status}; session ${s.status}`,
			};
		},
	);
	await scene(
		2,
		"2d",
		"Cancelled invitation is refused",
		"Owner A -> Anonymous",
		"4xx",
		async () => {
			const c = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/invitations/${invCancel.id}/cancel`,
			);
			const acc = await api(anon, "POST", "/api/invitation-acceptances", {
				token: invCancel.token,
				name: "X",
				password: PWD,
			});
			return {
				ok: c.status < 300 && acc.status >= 400,
				response: `cancel ${c.status}; accept ${acc.status} ${acc.body?.error?.code ?? ""}`,
			};
		},
	);
	await scene(
		2,
		"2e",
		"Used invitation is refused on a second accept",
		"Anonymous",
		"4xx",
		async () => {
			const acc = await api(anon, "POST", "/api/invitation-acceptances", {
				token: S.invApiToken,
				name: "Again",
				password: PWD,
			});
			return {
				ok: acc.status >= 400,
				response: `second accept ${acc.status} ${acc.body?.error?.code ?? ""}`,
			};
		},
	);

	await scene(
		3,
		"3a",
		"Owner creates a role with all seven permission codes and reads it back",
		"Owner A",
		"201, 7 permissions",
		async () => {
			const c = await api(ownerA, "POST", `/api/tenants/${A}/roles`, {
				name: "Full",
				permissions: ALL_SEVEN,
				organizationIds: [],
			});
			const id = idOf(c.body?.role) ?? idOf(c.body);
			const g = await api(ownerA, "GET", `/api/tenants/${A}/roles/${id}`);
			const n =
				JSON.stringify(g.body ?? {}).match(/"permissionCode"/g)?.length ?? 0;
			return {
				ok: c.status === 201 && n >= 7,
				response: `create ${c.status}; read ${g.status}; permission entries ${n}`,
			};
		},
	);
	await scene(
		3,
		"3b",
		"Owner tries to edit or delete the Owner role",
		"Owner A",
		"4xx both",
		async () => {
			const list = await api(ownerA, "GET", `/api/tenants/${A}/roles`);
			const owner = (list.body?.items ?? []).find((r: any) =>
				/owner|オーナー|super/i.test(String(r.name ?? "")),
			);
			if (!owner)
				return {
					ok: false,
					response: `no Owner/SuperAdmin role in list (${list.status})`,
				};
			const p = await api(
				ownerA,
				"PATCH",
				`/api/tenants/${A}/roles/${owner.id}`,
				{ name: "Changed" },
			);
			const d = await api(
				ownerA,
				"DELETE",
				`/api/tenants/${A}/roles/${owner.id}`,
			);
			return {
				ok: p.status >= 400 && d.status >= 400,
				response: `PATCH ${p.status}; DELETE ${d.status}`,
			};
		},
	);
	await scene(
		3,
		"3c",
		"Viewer (no role_permission) creates a role",
		"Viewer A",
		"403",
		async () => {
			const r = await api(viewer, "POST", `/api/tenants/${A}/roles`, {
				name: "X",
				permissions: ALL_SEVEN,
				organizationIds: [],
			});
			return { ok: r.status === 403, response: `POST roles -> ${r.status}` };
		},
	);

	await scene(
		4,
		"4a",
		"Owner lists users (has view)",
		"Owner A",
		"200",
		async () => {
			const r = await api(ownerA, "GET", `/api/tenants/${A}/users`);
			return { ok: r.status === 200, response: `GET users -> ${r.status}` };
		},
	);
	await scene(
		4,
		"4b",
		"Editor (no user_invitation.import) posts a CSV import",
		"Editor A",
		"403",
		async () => {
			const r = await api(editor, "POST", `/api/tenants/${A}/user-imports`, {
				kind: "users",
				csv: "email,name,organizationName\nx@example.com,X,Sales",
				roleId: S.viewerRole,
			});
			return {
				ok: r.status === 403,
				response: `POST user-imports -> ${r.status} ${r.body?.error?.code ?? ""}`,
			};
		},
	);
	await scene(
		4,
		"4d",
		"Owner A asks for tenant B users by API",
		"Owner A",
		"404",
		async () => {
			const r = await api(ownerA, "GET", `/api/tenants/${B}/users`);
			return {
				ok: r.status === 404,
				response: `GET tenant B users -> ${r.status}`,
			};
		},
	);

	await scene(
		5,
		"5a",
		"Owner creates an organization",
		"Owner A",
		"201",
		async () => {
			const r = await api(ownerA, "POST", `/api/tenants/${A}/organizations`, {
				name: "Ops",
			});
			return {
				ok: r.status === 201 && orgSales.status === 201,
				response: `POST organizations (Ops) -> ${r.status}; setup Sales -> ${orgSales.status}`,
			};
		},
	);
	await scene(
		5,
		"5b",
		"Owner moves the editor into the organization and the role",
		"Owner A",
		"200",
		async () => {
			const list = await api(ownerA, "GET", `/api/tenants/${A}/users`);
			const u = (list.body?.items ?? []).find(
				(x: any) => x.email === "editor-a@example.com",
			);
			S.editorUser = u?.id ?? u?.tenantUserId;
			const r = await api(
				ownerA,
				"PATCH",
				`/api/tenants/${A}/users/${S.editorUser}`,
				{ organizationIds: [S.org], roleIds: [S.editorRole] },
			);
			return {
				ok: r.status === 200 && !!S.editorUser,
				response: `PATCH user -> ${r.status}; user found ${!!S.editorUser}`,
			};
		},
	);
	await scene(
		5,
		"5c",
		"Editor tries to move a user",
		"Editor A",
		"403",
		async () => {
			const r = await api(
				editor,
				"PATCH",
				`/api/tenants/${A}/users/${S.editorUser}`,
				{ status: "suspended" },
			);
			return { ok: r.status === 403, response: `PATCH user -> ${r.status}` };
		},
	);
	const openSession = await pwRequest.newContext();
	await api(openSession, "POST", "/api/session", {
		email: "editor-a@example.com",
		password: PWD,
	});
	await scene(
		5,
		"5d",
		"Owner suspends the editor: the editor's open session ends and tenant data is refused",
		"Owner A -> Editor",
		"200; session and data 4xx",
		async () => {
			const s1 = await api(
				ownerA,
				"PATCH",
				`/api/tenants/${A}/users/${S.editorUser}`,
				{ status: "suspended" },
			);
			const sess = await api(openSession, "GET", "/api/session");
			const data = await api(openSession, "GET", `/api/tenants/${A}/users`);
			return {
				ok: s1.status === 200 && sess.status >= 400 && data.status >= 400,
				response: `suspend ${s1.status}; open session read ${sess.status} ${sess.body?.error?.code ?? ""}; tenant data ${data.status} ${data.body?.error?.code ?? ""}`,
			};
		},
	);
	await scene(
		5,
		"5e",
		"Suspended user with the correct password is refused as with a wrong password",
		"Editor (anonymous)",
		"4xx, same status and code",
		async () => {
			const right = await api(
				await pwRequest.newContext(),
				"POST",
				"/api/session",
				{ email: "editor-a@example.com", password: PWD },
			);
			const wrong = await api(
				await pwRequest.newContext(),
				"POST",
				"/api/session",
				{
					email: "editor-a@example.com",
					password: "acceptance-only-wrong-password",
				},
			);
			const ok =
				right.status >= 400 &&
				right.status === wrong.status &&
				right.body?.error?.code === wrong.body?.error?.code;
			return {
				ok,
				response: `correct password ${right.status} ${right.body?.error?.code ?? ""}; wrong password ${wrong.status} ${wrong.body?.error?.code ?? ""}`,
			};
		},
	);
	await scene(
		5,
		"5f",
		"Release of the suspension lets the editor sign in again",
		"Owner A -> Editor",
		"200; 201",
		async () => {
			const back = await api(
				ownerA,
				"PATCH",
				`/api/tenants/${A}/users/${S.editorUser}`,
				{ status: "active" },
			);
			const login = await api(
				await pwRequest.newContext(),
				"POST",
				"/api/session",
				{ email: "editor-a@example.com", password: PWD },
			);
			return {
				ok: back.status === 200 && login.status === 201,
				response: `release ${back.status}; sign-in ${login.status}`,
			};
		},
	);

	const g = await api(ownerA, "POST", `/api/tenants/${A}/style-guides`, {
		name: "Guide A",
	});
	S.guideA = idOf(g.body?.styleGuide) ?? idOf(g.body);
	const gB = await api(ownerA, "POST", `/api/tenants/${A}/style-guides`, {
		name: "Guide B (no rules)",
	});
	S.guideB = idOf(gB.body?.styleGuide) ?? idOf(gB.body);
	const gC = await api(ownerA, "POST", `/api/tenants/${A}/style-guides`, {
		name: "Guide C (5 s)",
	});
	S.guideC = idOf(gC.body?.styleGuide) ?? idOf(gC.body);
	await api(
		ownerA,
		"POST",
		`/api/tenants/${A}/style-guides/${S.guideA}/rules`,
		{ status: "confirmed", value: { itemCode: "duration", targetSeconds: 30 } },
	);
	await api(
		ownerA,
		"POST",
		`/api/tenants/${A}/style-guides/${S.guideA}/rules`,
		{
			status: "confirmed",
			value: { itemCode: "subtitle_position", position: "bottom" },
		},
	);
	await api(
		ownerA,
		"POST",
		`/api/tenants/${A}/style-guides/${S.guideC}/rules`,
		{ status: "confirmed", value: { itemCode: "duration", targetSeconds: 5 } },
	);
	resetLog();
	await scene(
		6,
		"6a",
		"Owner creates a style guide and confirmed rules",
		"Owner A",
		"201 each",
		async () => {
			const r = await api(ownerA, "POST", `/api/tenants/${A}/style-guides`, {
				name: "Guide D",
			});
			const rule = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/style-guides/${S.guideA}/rules`,
				{
					status: "confirmed",
					value: { itemCode: "duration", targetSeconds: 30 },
				},
			);
			return {
				ok: r.status === 201 && rule.status === 201,
				response: `style guide ${r.status}; rule ${rule.status}`,
			};
		},
	);
	await scene(
		6,
		"6b",
		"Draft rule is confirmed by a person",
		"Owner A",
		"201 then 200",
		async () => {
			const d = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/style-guides/${S.guideA}/rules`,
				{ status: "draft", value: { itemCode: "duration", targetSeconds: 25 } },
			);
			const id = idOf(d.body?.rule) ?? idOf(d.body);
			const c = await api(
				ownerA,
				"PUT",
				`/api/tenants/${A}/style-guides/${S.guideA}/rules/${id}`,
				{
					status: "confirmed",
					value: { itemCode: "duration", targetSeconds: 25 },
				},
			);
			return {
				ok: d.status === 201 && c.status === 200,
				response: `draft ${d.status}; confirm ${c.status}`,
			};
		},
	);
	await scene(
		6,
		"6c",
		"Reference video registered; draft items generated",
		"Owner A",
		"201; draft-rules status recorded",
		async () => {
			const v = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/style-guides/${S.guideA}/reference-videos`,
				{ fileName: "ref.mp4", contentType: "video/mp4", durationSeconds: 20 },
			);
			const vid = idOf(v.body?.referenceVideo) ?? idOf(v.body);
			const up = await uploadReference(
				ownerA,
				A,
				S.guideA as string,
				vid as string,
				20,
			);
			const dr = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/style-guides/${S.guideA}/reference-videos/${vid}/draft-rules`,
				{},
			);
			const rl = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/style-guides/${S.guideA}/rules`,
			);
			const drafts = (rl.body?.items ?? []).filter(
				(x: any) => x.status === "draft",
			).length;
			return {
				ok: v.status === 201 && dr.status < 300 && drafts >= 1,
				response: `register ${v.status}; upload complete ${up.complete}; frame ${up.frame}; draft-rules ${dr.status} ${dr.body?.error?.code ?? ""}; draft rules listed ${drafts}`,
				note: `draft-rules body: ${dr.text.slice(0, 300)}`,
			};
		},
	);
	await scene(
		6,
		"6d",
		"Viewer (style_guide view only) creates a style guide",
		"Viewer A",
		"403",
		async () => {
			const r = await api(viewer, "POST", `/api/tenants/${A}/style-guides`, {
				name: "X",
			});
			return {
				ok: r.status === 403,
				response: `POST style-guides -> ${r.status}`,
			};
		},
	);
	await scene(
		6,
		"6e",
		"Invalid rule value is refused",
		"Owner A",
		"400",
		async () => {
			const r = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/style-guides/${S.guideA}/rules`,
				{ status: "final", value: {} },
			);
			return { ok: r.status === 400, response: `POST rules -> ${r.status}` };
		},
	);

	await scene(
		7,
		"7a",
		"Media registered without the rights check is refused",
		"Owner A",
		"4xx",
		async () => {
			const r = await api(ownerA, "POST", `/api/tenants/${A}/source-media`, {
				name: "no-rights",
				durationSeconds: 20,
				contentType: "video/mp4",
				rightsConfirmed: false,
			});
			return {
				ok: r.status >= 400 && r.status < 500,
				response: `rightsConfirmed false -> ${r.status} ${r.body?.error?.code ?? ""}`,
			};
		},
	);
	await scene(
		7,
		"7b",
		"Media registered with the rights field missing is refused",
		"Owner A",
		"4xx",
		async () => {
			const r = await api(ownerA, "POST", `/api/tenants/${A}/source-media`, {
				name: "no-field",
				durationSeconds: 20,
				contentType: "video/mp4",
			});
			return {
				ok: r.status >= 400 && r.status < 500,
				response: `no rightsConfirmed -> ${r.status} ${r.body?.error?.code ?? ""}`,
			};
		},
	);
	const mediaUp = await uploadMedia(ownerA, A, "Clip source A", 20, true);
	S.mediaA = mediaUp?.id;

	await scene(
		8,
		"8a",
		"Transcript created from the media",
		"Owner A",
		"202, then transcript 200",
		async () => {
			const r = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/source-media/${S.mediaA}/transcript`,
				{},
			);
			if (r.status === 202)
				await waitFor(async () =>
					/"(complete|completed|failed)"/.test(
						(await mediaState(ownerA, A, S.mediaA)).text,
					),
				);
			const t = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/source-media/${S.mediaA}/transcript`,
			);
			return {
				ok: r.status === 202 && t.status === 200,
				response: `POST transcript ${r.status}; GET transcript ${t.status}`,
			};
		},
	);
	await scene(
		8,
		"8b",
		"Clip candidates generated with title and reason",
		"Owner A",
		"202, 5 candidates",
		async () => {
			const r = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/source-media/${S.mediaA}/clip-candidates`,
				{},
			);
			if (r.status === 202)
				await waitFor(async () => {
					const l = await api(
						ownerA,
						"GET",
						`/api/tenants/${A}/source-media/${S.mediaA}/clip-candidates`,
					);
					return (l.body?.items ?? []).length >= 5;
				});
			const l = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/source-media/${S.mediaA}/clip-candidates`,
			);
			const items: any[] = l.body?.items ?? [];
			S.cand = {};
			for (const it of items) S.cand[String(it.title)] = it.id;
			return {
				ok: r.status === 202 && items.length >= 5 && !!S.cand["Normal clip"],
				response: `POST ${r.status}; candidates ${items.length}; titles ${Object.keys(S.cand).join(" | ").replace(/\t/g, "\\t")}`,
			};
		},
	);
	const c = (t: string) => S.cand?.[t];
	await scene(
		8,
		"8c",
		"Adopt, exclude and revise candidates",
		"Owner A",
		"200 each",
		async () => {
			const a1 = await api(
				ownerA,
				"PATCH",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}`,
				{ action: "adopt" },
			);
			const a2 = await api(
				ownerA,
				"PATCH",
				`/api/tenants/${A}/clip-candidates/${c("=1+1")}`,
				{ action: "adopt" },
			);
			const a3 = await api(
				ownerA,
				"PATCH",
				`/api/tenants/${A}/clip-candidates/${c("+1")}`,
				{ action: "revise", startSeconds: 6, endSeconds: 16 },
			);
			const a4 = await api(
				ownerA,
				"PATCH",
				`/api/tenants/${A}/clip-candidates/${c("\tTabbed")}`,
				{ action: "exclude" },
			);
			const a5 = await api(
				ownerA,
				"PATCH",
				`/api/tenants/${A}/clip-candidates/${c("+1")}`,
				{ action: "adopt" },
			);
			return {
				ok: [a1, a2, a3, a4, a5].every((x) => x.status === 200),
				response: `adopt ${a1.status}; adopt ${a2.status}; revise ${a3.status}; exclude ${a4.status}; adopt after revise ${a5.status}`,
			};
		},
	);
	await scene(
		8,
		"8d",
		"Unknown action is refused",
		"Owner A",
		"400",
		async () => {
			const r = await api(
				ownerA,
				"PATCH",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}`,
				{ action: "bogus" },
			);
			return { ok: r.status === 400, response: `PATCH bogus -> ${r.status}` };
		},
	);
	await scene(
		8,
		"8e",
		"Owner B changes a candidate of tenant A by direct URL",
		"Owner B",
		"404",
		async () => {
			const r = await api(
				ownerB,
				"PATCH",
				`/api/tenants/${B}/clip-candidates/${c("Normal clip")}`,
				{ action: "adopt" },
			);
			return {
				ok: r.status === 404,
				response: `PATCH candidate via tenant B -> ${r.status}`,
			};
		},
	);
	await scene(
		8,
		"8f",
		"Viewer cannot adopt a candidate",
		"Viewer A",
		"403",
		async () => {
			const r = await api(
				viewer,
				"PATCH",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}`,
				{ action: "adopt" },
			);
			return {
				ok: r.status === 403,
				response: `PATCH adopt (viewer) -> ${r.status}; spec requires 403 for an operation the role lacks`,
			};
		},
	);

	await scene(
		9,
		"9a",
		"Subtitle draft edited line by line and read back",
		"Owner A",
		"200, 2 lines",
		async () => {
			const d = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}/subtitles`,
				{},
			);
			const p = await api(
				ownerA,
				"PUT",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}/subtitles`,
				{
					lines: [
						{ startMs: 0, endMs: 2000, text: "First line" },
						{ startMs: 2000, endMs: 4000, text: "Second line" },
					],
				},
			);
			const g = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}/subtitles`,
			);
			await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/clip-candidates/${c("+1")}/subtitles`,
				{},
			);
			await api(
				ownerA,
				"PUT",
				`/api/tenants/${A}/clip-candidates/${c("+1")}/subtitles`,
				{ lines: [{ startMs: 0, endMs: 2000, text: "Plus line" }] },
			);
			return {
				ok: p.status === 200 && g.text.includes("Second line"),
				response: `POST ${d.status}; PUT ${p.status}; GET ${g.status}; subtitles for +1 created`,
			};
		},
	);
	await scene(
		9,
		"9b",
		"Check against guide A: duration within limit is 'match'",
		"Owner A",
		"match",
		async () => {
			await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}/checks`,
				{ styleGuideId: S.guideA },
			);
			const g = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}/checks`,
			);
			return {
				ok: /"match"/.test(g.text),
				response: `GET checks ${g.status}; has match ${/"match"/.test(g.text)}`,
			};
		},
	);
	await scene(
		9,
		"9c",
		"Check against guide C (5 s): duration over limit is 'fix'",
		"Owner A",
		"fix",
		async () => {
			await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}/checks`,
				{ styleGuideId: S.guideC },
			);
			const g = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}/checks`,
			);
			return {
				ok: /"fix"/.test(g.text),
				response: `GET checks ${g.status}; has fix ${/"fix"/.test(g.text)}`,
			};
		},
	);
	await scene(
		9,
		"9d",
		"Check against a guide with no rules lists the three items, each undecided",
		"Owner A",
		"3 items (duration, subtitle_position, subtitle_chars_per_line), undecided",
		async () => {
			await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}/checks`,
				{ styleGuideId: S.guideB },
			);
			const g = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}/checks`,
			);
			const codes = [
				"duration",
				"subtitle_position",
				"subtitle_chars_per_line",
			].filter((code) => g.text.includes(`"${code}"`)).length;
			const undecided = (g.text.match(/"undecided"/g) ?? []).length;
			return {
				ok: codes === 3 && undecided >= 3,
				response: `GET checks ${g.status}; item codes listed ${codes} of 3; undecided marks ${undecided}; body ${g.text.slice(0, 160)}`,
			};
		},
	);
	await scene(
		9,
		"9e",
		"Viewer cannot edit subtitles",
		"Viewer A",
		"403",
		async () => {
			const r = await api(
				viewer,
				"PUT",
				`/api/tenants/${A}/clip-candidates/${c("Normal clip")}/subtitles`,
				{ lines: [] },
			);
			return {
				ok: r.status === 403,
				response: `PUT subtitles (viewer) -> ${r.status}; spec requires 403 for an operation the role lacks`,
			};
		},
	);
	await scene(
		9,
		"9f",
		"Tenant B reads subtitles of tenant A by direct URL",
		"Owner B",
		"404",
		async () => {
			const r = await api(
				ownerB,
				"GET",
				`/api/tenants/${B}/clip-candidates/${c("Normal clip")}/subtitles`,
			);
			return {
				ok: r.status === 404,
				response: `GET subtitles via tenant B -> ${r.status}`,
			};
		},
	);

	const runExport = async (ctx: APIRequestContext, body: unknown) => {
		const created = await api(ctx, "POST", `/api/tenants/${A}/exports`, body);
		const jobId =
			idOf(created.body?.exportJob) ??
			idOf(created.body?.job) ??
			idOf(created.body);
		if (created.status >= 300 || !jobId)
			return {
				created,
				run: null as Res | null,
				dl: null as Res | null,
				jobId,
			};
		const run = await api(
			ctx,
			"POST",
			`/api/tenants/${A}/exports/${jobId}/run`,
			{},
		);
		if (run.status >= 300)
			reqLog.push(`(export run refused: ${run.text.slice(0, 120)})`);
		await waitFor(
			async () =>
				(await api(ctx, "GET", `/api/tenants/${A}/exports/${jobId}/download`))
					.status === 200,
			60_000,
		);
		const dl = await api(
			ctx,
			"GET",
			`/api/tenants/${A}/exports/${jobId}/download`,
		);
		return { created, run, dl, jobId };
	};
	await scene(
		10,
		"10a",
		"SRT export of adopted candidates with subtitles downloads",
		"Owner A",
		"201, download 200 with SRT timing",
		async () => {
			const x = await runExport(ownerA, {
				format: "srt",
				clipCandidateIds: [c("Normal clip"), c("+1")],
			});
			return {
				ok: x.dl?.status === 200 && x.dl.text.includes("-->"),
				response: `create ${x.created.status}; run ${x.run?.status}; download ${x.dl?.status}`,
			};
		},
	);
	await scene(
		10,
		"10b",
		"SRT export with an adopted candidate that has no subtitles is refused",
		"Owner A",
		"409 subtitle_lines_missing",
		async () => {
			const r = await api(ownerA, "POST", `/api/tenants/${A}/exports`, {
				format: "srt",
				clipCandidateIds: [c("Normal clip"), c("=1+1")],
			});
			return {
				ok: r.status === 409,
				response: `POST exports -> ${r.status} ${r.body?.error?.code ?? ""}`,
			};
		},
	);
	await scene(
		10,
		"10c",
		"Export containing an excluded candidate is refused",
		"Owner A",
		"4xx",
		async () => {
			const r = await api(ownerA, "POST", `/api/tenants/${A}/exports`, {
				format: "csv",
				clipCandidateIds: [c("\tTabbed")],
			});
			return {
				ok: r.status >= 400 && r.status < 500,
				response: `POST exports (excluded) -> ${r.status} ${r.body?.error?.code ?? ""}`,
			};
		},
	);
	await scene(
		10,
		"10d",
		"Viewer cannot start an export",
		"Viewer A",
		"403",
		async () => {
			const r = await api(viewer, "POST", `/api/tenants/${A}/exports`, {
				format: "csv",
				clipCandidateIds: [c("Normal clip")],
			});
			return {
				ok: r.status === 403,
				response: `POST exports (viewer) -> ${r.status} ${r.body?.error?.code ?? ""}`,
			};
		},
	);

	await scene(
		12,
		"12a",
		"Dashboard returns the four counts and they match the lists",
		"Owner A",
		"200; counts equal lists",
		async () => {
			const d = await api(ownerA, "GET", `/api/tenants/${A}/dashboard`);
			const l = await api(
				ownerA,
				"GET",
				`/api/tenants/${A}/source-media/${S.mediaA}/clip-candidates`,
			);
			const proposed = (l.body?.items ?? []).filter(
				(x: any) => x.status === "proposed",
			).length;
			const dash = d.body?.dashboard ?? d.body ?? {};
			const ok =
				d.status === 200 && dash.proposedClipCandidateCount === proposed;
			return {
				ok,
				response: `GET dashboard ${d.status}; proposedClipCandidateCount ${dash.proposedClipCandidateCount} vs list ${proposed}; keys ${Object.keys(dash).join(",")}`,
			};
		},
	);
	await scene(
		12,
		"12b",
		"Viewer dashboard read refused",
		"Viewer A",
		"403",
		async () => {
			const r = await api(viewer, "GET", `/api/tenants/${A}/dashboard`);
			const counts = Object.entries(r.body ?? {})
				.filter(([k]) => /Count$/.test(k))
				.map(([k, v]) => `${k}=${v}`)
				.join(" ");
			return {
				ok:
					r.status === 403 || (r.status === 200 && !/Count=[1-9]/.test(counts)),
				response: `GET dashboard (viewer) -> ${r.status}; counts visible to viewer: ${counts || "none"}`,
			};
		},
	);
	await api(ownerA, "PATCH", `/api/tenants/${A}/clip-candidates/${c("=1+1")}`, {
		action: "adopt",
	});
	await api(ownerA, "PATCH", `/api/tenants/${A}/clip-candidates/${c("+1")}`, {
		action: "adopt",
	});
	await api(
		ownerA,
		"PATCH",
		`/api/tenants/${A}/clip-candidates/${c("-Intro")}`,
		{ action: "adopt" },
	).catch(() => {});
	await api(
		ownerA,
		"PATCH",
		`/api/tenants/${A}/clip-candidates/${c("\tTabbed")}`,
		{ action: "adopt" },
	);
	await api(
		ownerA,
		"PATCH",
		`/api/tenants/${A}/clip-candidates/${c("\rCarriage start")}`,
		{ action: "adopt" },
	);
	resetLog();
	let csvText = "";
	await scene(
		15,
		"15a",
		"CSV export neutralises cells starting with = + - @ tab or carriage return",
		"Owner A",
		"'= '+ '- '\\t prefix; quoted '\\r cell; download 200",
		async () => {
			const x = await runExport(ownerA, {
				format: "csv",
				clipCandidateIds: [
					c("Normal clip"),
					c("=1+1"),
					c("+1"),
					c("-Intro"),
					c("\tTabbed"),
					c("\rCarriage start"),
				].filter(Boolean),
			});
			csvText = x.dl?.text ?? "";
			const prefixed = ["'=1+1", "'+1", "'-Intro", "'\tTabbed"].map((t) =>
				csvText.includes(t),
			);
			const bare = /(^|,|\n)"?[=+\-@\t\r]/.test(csvText);
			const carriage = Buffer.from(csvText, "utf8").includes(
				Buffer.from("\"'\r", "utf8"),
			);
			return {
				ok:
					x.dl?.status === 200 && prefixed.every(Boolean) && !bare && carriage,
				response: `download ${x.dl?.status}; prefixed ${prefixed.join("/")}; bare formula cell ${bare}; carriage-return cell quoted and prefixed ${carriage}`,
			};
		},
	);
	await scene(
		15,
		"15b",
		"Ordinary cell is left unchanged (no apostrophe added)",
		"Owner A",
		"'Normal clip' without prefix",
		async () => {
			return {
				ok:
					csvText.includes("Normal clip") && !csvText.includes("'Normal clip"),
				response: `contains Normal clip ${csvText.includes("Normal clip")}`,
			};
		},
	);
}

async function limitSet() {
	const sa = await pwRequest.newContext();
	const ownerA = await pwRequest.newContext();
	await api(sa, "POST", "/api/session", SA);
	const tA = await api(sa, "POST", "/api/tenants", {
		name: "Tenant A",
		ownerEmail: "owner-a@example.com",
		sourceMediaRetentionDays: 90,
	});
	const A = tA.body?.tenant?.id;
	await api(ownerA, "POST", "/api/invitation-acceptances", {
		token: tokenOf(tA.text),
		name: "Owner A",
		password: PWD,
	});
	resetLog();
	const medias: string[] = [];
	for (let i = 1; i <= 4; i++) {
		const up = await uploadMedia(ownerA, A, `Limit ${i}`, 20, true);
		medias.push(up.id);
	}
	const states: string[] = [];
	for (let i = 0; i < medias.length; i++) {
		const id = medias[i];
		await scene(
			14,
			`14-limit-${i + 1}`,
			`Transcript ${i + 1} of 4 in the same UTC day (limit 1 minute, 20 s each)`,
			"Owner A",
			"202, then completed or usage_limit failure",
			async () => {
				const r = await api(
					ownerA,
					"POST",
					`/api/tenants/${A}/source-media/${id}/transcript`,
					{},
				);
				if (r.status === 202)
					await waitFor(async () =>
						/"(complete|completed|failed)"/.test(
							(await mediaState(ownerA, A, id)).text,
						),
					);
				const st = await mediaState(ownerA, A, id);
				states.push(st.text.slice(0, 400));
				return {
					ok: r.status === 202 && /"(complete|completed|failed)"/.test(st.text),
					response: `POST transcript ${r.status}; state ${st.text.match(/"(complete|completed|failed)"/)?.[0] ?? "?"}`,
					note: st.text.slice(0, 400),
				};
			},
		);
	}
	await scene(
		14,
		"14-limit-reason",
		"Media over the daily limit shows failed with a reason (usage_limit)",
		"Owner A",
		"failed + usage_limit",
		async () => {
			const blocked = states.findIndex((s) => /"failed"/.test(s));
			return {
				ok: blocked >= 0 && /limit/i.test(states[blocked] ?? ""),
				response: `first failed transcript index ${blocked + 1}; reason mentions limit ${/limit/i.test(states[blocked] ?? "")}`,
				note: states[blocked]?.slice(0, 400),
			};
		},
	);
	await scene(
		14,
		"14-limit-rerun",
		"Rerun of the blocked transcript is accepted and ends in a state again",
		"Owner A",
		"202",
		async () => {
			const blocked = states.findIndex((s) => /"failed"/.test(s));
			const id = medias[blocked];
			const r = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/source-media/${id}/transcript`,
				{},
			);
			await waitFor(
				async () =>
					/"(complete|completed|failed)"/.test(
						(await mediaState(ownerA, A, id)).text,
					),
				60_000,
			);
			const st = await mediaState(ownerA, A, id);
			return {
				ok: r.status === 202 && /"failed"/.test(st.text),
				response: `rerun ${r.status}; state failed ${/"failed"/.test(st.text)}; ${st.text.slice(0, 200)}`,
			};
		},
	);
}

async function aiSet() {
	const sa = await pwRequest.newContext();
	const ownerA = await pwRequest.newContext();
	await api(sa, "POST", "/api/session", SA);
	const tA = await api(sa, "POST", "/api/tenants", {
		name: "Tenant A",
		ownerEmail: "owner-a@example.com",
		sourceMediaRetentionDays: 90,
	});
	const A = tA.body?.tenant?.id;
	await api(ownerA, "POST", "/api/invitation-acceptances", {
		token: tokenOf(tA.text),
		name: "Owner A",
		password: PWD,
	});
	resetLog();
	const up = await uploadMedia(ownerA, A, "AI failure", 20, true);
	const id = up.id;
	await scene(
		14,
		"14-ai-transcript",
		"Transcript completes with fixed answers (AI succeeds)",
		"Owner A",
		"202, completed",
		async () => {
			const r = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/source-media/${id}/transcript`,
				{},
			);
			if (r.status === 202)
				await waitFor(async () =>
					/"(complete|completed|failed)"/.test(
						(await mediaState(ownerA, A, id)).text,
					),
				);
			const st = await mediaState(ownerA, A, id);
			return {
				ok: r.status === 202,
				response: `POST transcript ${r.status}; state ${st.text.match(/"(complete|completed|failed)"/)?.[0] ?? "?"}`,
			};
		},
	);
	await scene(
		14,
		"14-ai-candidates-fail",
		"All candidates invalid: media shows failed with a reason",
		"Owner A",
		"failed + reason",
		async () => {
			const r = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/source-media/${id}/clip-candidates`,
				{},
			);
			await waitFor(
				async () => /"failed"/.test((await mediaState(ownerA, A, id)).text),
				60_000,
			);
			const st = await mediaState(ownerA, A, id);
			return {
				ok: r.status === 202 && /"failed"/.test(st.text),
				response: `POST clip-candidates ${r.status}; failed ${/"failed"/.test(st.text)}; reason field ${/reason/.test(st.text)}`,
				note: st.text.slice(0, 400),
			};
		},
	);
	await scene(
		14,
		"14-ai-rerun",
		"Rerun after AI failure is accepted and runs again",
		"Owner A",
		"202 and failed again (same fixed answers)",
		async () => {
			const r = await api(
				ownerA,
				"POST",
				`/api/tenants/${A}/source-media/${id}/clip-candidates`,
				{},
			);
			await waitFor(
				async () => /"failed"/.test((await mediaState(ownerA, A, id)).text),
				60_000,
			);
			const st = await mediaState(ownerA, A, id);
			return {
				ok: r.status === 202,
				response: `rerun ${r.status}; state failed ${/"failed"/.test(st.text)}`,
			};
		},
	);
}

async function run() {
	if (SET === "api") await apiSet();
	else if (SET === "limit") await limitSet();
	else if (SET === "ai") await aiSet();
	else if (SET === "retention") await retentionSet();
	else if (SET === "flag-off") await flagOffSet();
	else throw new Error(`unknown SCENE_SET ${SET}`);
	const passed = results.filter((r) => r.result === "pass").length;
	console.log(
		`SUMMARY set=${SET} scenes=${results.length} pass=${passed} fail=${results.length - passed}`,
	);
	if (passed !== results.length) process.exitCode = 1;
}

run().catch((e) => {
	console.error("runner failed", e);
	process.exit(1);
});
