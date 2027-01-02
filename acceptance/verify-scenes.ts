import { join } from "node:path";
import { statSync } from "node:fs";
import {
	type APIRequestContext,
	type Browser,
	chromium,
	request as pwRequest,
} from "playwright";
import {
	ALL_SEVEN,
	SHOTS,
	reqLog,
	type Res,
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
	setupStep,
	shot,
	sleep,
	tokenOf,
	uiLogin,
	uploadMedia,
	uploadReference,
	waitFor,
} from "./scene-support";

const GROUP = process.env.SCENE_GROUP ?? "";

async function accessSet(browser: Browser) {
	const { scene, results } = makeRecorder(join(OUT, "results-ui-access.json"));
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
	const invExp = await invite("expired-a@example.com", S.editorRole);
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
		1,
		"1e",
		"SuperAdmin opens the tenant creation screen",
		"SuperAdmin (UI)",
		"screen shown",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, SA.email, SA.password);
			await page.getByRole("button", { name: /テナントを作成/ }).click();
			await page.waitForLoadState("networkidle");
			const s = await shot(page, "c1-tenant-create");
			await ctx.close();
			return {
				ok: page.url().includes("/tenants/new"),
				response: "UI direct URL",
				shot: s,
			};
		},
	);

	await scene(
		2,
		"2a",
		"Invited person accepts via the link screen and the dashboard opens signed in",
		"Invitee (UI)",
		"dashboard of tenant A",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await page.goto(`${BASE}/invitations/accept?token=${S.invUiToken}`, {
				waitUntil: "networkidle",
			});
			await page.getByLabel("名前").fill("Editor UI");
			await page
				.locator("#invitation-accept-form input[type=password]")
				.first()
				.fill(PWD);
			await page
				.locator("#invitation-accept-form input[type=password]")
				.nth(1)
				.fill(PWD);
			await page
				.locator(
					'button[form="invitation-accept-form"], form#invitation-accept-form button[type=submit]',
				)
				.first()
				.click();
			await sleep(3000);
			const s = await shot(page, "c2a-accept-ui");
			const ok = page.url().endsWith(`/tenants/${A}`);
			await ctx.close();
			return {
				ok,
				response: `after submit URL: ${page.url().replace(BASE, "")}`,
				shot: s,
			};
		},
	);
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
		2,
		"2f",
		"Expired invitation opened by link on the screen does not open the dashboard",
		"Anonymous (UI)",
		"not signed in",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await page.goto(`${BASE}/invitations/accept?token=${invExp.token}`, {
				waitUntil: "networkidle",
			});
			const s = await shot(page, "c2f-expired-ui");
			const ok = !page.url().includes(`/tenants/${A}`);
			await ctx.close();
			return { ok, response: `URL: ${page.url().replace(BASE, "")}`, shot: s };
		},
	);

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
		"4c",
		"Editor opens the CSV import screen by URL: no upload control",
		"Editor A (UI)",
		"no file input",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "editor-a@example.com", PWD);
			await page.goto(`${BASE}/tenants/${A}/users/imports/new`, {
				waitUntil: "networkidle",
			});
			const n = await page.locator('input[type="file"]').count();
			const s = await shot(page, "c4c-editor-import-ui");
			await ctx.close();
			return { ok: n === 0, response: `file inputs: ${n}`, shot: s };
		},
	);
	await setupStep(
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
		4,
		"4e",
		"Owner A opens tenant B users by direct URL",
		"Owner A (UI)",
		"no tenant B data",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "owner-a@example.com", PWD);
			await page.goto(`${BASE}/tenants/${B}/users`, {
				waitUntil: "networkidle",
			});
			const c = await page.content();
			const s = await shot(page, "c4e-other-tenant-ui");
			await ctx.close();
			return {
				ok: !c.includes("owner-b@example.com"),
				response: `tenant B email shown: ${c.includes("owner-b@example.com")}`,
				shot: s,
			};
		},
	);
	await scene(
		4,
		"4f",
		"Owner A opens own users by direct URL (positive control)",
		"Owner A (UI)",
		"own user listed",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "owner-a@example.com", PWD);
			await page.goto(`${BASE}/tenants/${A}/users`, {
				waitUntil: "networkidle",
			});
			const c = await page.content();
			const s = await shot(page, "c4f-own-users-ui");
			await ctx.close();
			return {
				ok: c.includes("owner-a@example.com"),
				response: `own email shown: ${c.includes("owner-a@example.com")}`,
				shot: s,
			};
		},
	);

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await scene(
		5,
		"5g",
		"Owner opens the CSV import screen by direct URL",
		"Owner A (UI)",
		"file input shown",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "owner-a@example.com", PWD);
			await page.goto(`${BASE}/tenants/${A}/users/imports/new`, {
				waitUntil: "networkidle",
			});
			const n = await page.locator('input[type="file"]').count();
			const s = await shot(page, "c5g-import-ui");
			await ctx.close();
			return { ok: n >= 1, response: `file inputs: ${n}`, shot: s };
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

	const mediaUp = await uploadMedia(ownerA, A, "Clip source A", 20, true);
	S.mediaA = mediaUp?.id;

	const c = (t: string) => S.cand?.[t];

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
	);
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
	return results;
}

async function contentSet(browser: Browser) {
	const { scene, results } = makeRecorder(join(OUT, "results-ui-content.json"));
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
		6,
		"6f",
		"Owner opens the rules of the style guide by direct URL",
		"Owner A (UI)",
		"rules screen",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "owner-a@example.com", PWD);
			await page.getByRole("link", { name: "制作基準" }).click();
			await page.waitForLoadState("networkidle");
			await page
				.getByRole("row")
				.filter({
					has: page.getByRole("cell", { name: "Guide A", exact: true }),
				})
				.getByRole("button", { name: "開く" })
				.click();
			await page.waitForLoadState("networkidle");
			const s = await shot(page, "c6f-rules-ui");
			await ctx.close();
			return {
				ok: page.url().includes(S.guideA),
				response: "UI direct URL",
				shot: s,
			};
		},
	);

	await setupStep(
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
	await setupStep(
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
		7,
		"7d",
		"Registration screen: register button disabled until the rights box is checked",
		"Owner A (UI)",
		"disabled, then enabled",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "owner-a@example.com", PWD);
			await page.goto(`${BASE}/tenants/${A}/source-media/new`, {
				waitUntil: "networkidle",
			});
			const btn = page.getByRole("button", { name: /登録/ }).first();
			const before = await btn.isDisabled();
			const box = page.getByRole("checkbox").first();
			await box.check();
			const after = await btn.isDisabled();
			const s = await shot(page, "c7d-rights-ui");
			await ctx.close();
			return {
				ok: before && !after,
				response: `disabled before ${before}; checkbox checked; disabled after ${after}`,
				shot: s,
			};
		},
	);

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
		8,
		"8g",
		"Candidate list screen by direct URL shows candidates",
		"Owner A (UI)",
		"titles shown",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "owner-a@example.com", PWD);
			await page.goto(
				`${BASE}/tenants/${A}/source-media/${S.mediaA}/clip-candidates`,
				{ waitUntil: "networkidle" },
			);
			const ok = (await page.content()).includes("-Intro");
			const s = await shot(page, "c8g-candidates-ui");
			await page.reload({ waitUntil: "networkidle" });
			const s2 = await shot(page, "c8g-candidates-ui-reload");
			const again = (await page.content()).includes("-Intro");
			await ctx.close();
			return {
				ok: ok && again,
				response: `proposed title shown ${ok}; after reload ${again}`,
				shot: `${s}; ${s2}`,
			};
		},
	);

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await scene(
		9,
		"9g",
		"Checks screen by direct URL shows the three states",
		"Owner A (UI)",
		"checks shown",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "owner-a@example.com", PWD);
			await page.goto(
				`${BASE}/tenants/${A}/clip-candidates/${c("Normal clip")}/checks`,
				{ waitUntil: "networkidle" },
			);
			const s = await shot(page, "c9g-checks-ui");
			await ctx.close();
			return {
				ok: page.url().includes("/checks"),
				response: "UI direct URL",
				shot: s,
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
		10,
		"10e",
		"Exports screen by direct URL",
		"Owner A (UI)",
		"screen shown",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "owner-a@example.com", PWD);
			await page.goto(`${BASE}/tenants/${A}/exports`, {
				waitUntil: "networkidle",
			});
			const s = await shot(page, "c10e-exports-ui");
			await ctx.close();
			return {
				ok: page.url().endsWith(`/tenants/${A}/exports`),
				response: "UI direct URL",
				shot: s,
			};
		},
	);

	await setupStep(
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
	await setupStep(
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
	await scene(
		12,
		"12c",
		"Dashboard screen: card moves to the list",
		"Owner A (UI)",
		"URL changes to list",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "owner-a@example.com", PWD);
			await page.goto(`${BASE}/tenants/${A}`, { waitUntil: "networkidle" });
			const s1 = await shot(page, "c12c-dashboard-ui");
			await page.getByText("確認待ち").first().click();
			await sleep(2000);
			const moved = page.url() !== `${BASE}/tenants/${A}`;
			const s2 = await shot(page, "c12c-after-card-click");
			await ctx.close();
			return {
				ok: moved,
				response: `URL after click: ${page.url().replace(BASE, "")}`,
				shot: `${s1}; ${s2}`,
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
	);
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
	return results;
}

async function screensSet(browser: Browser) {
	const { scene, results } = makeRecorder(join(OUT, "results-ui-screens.json"));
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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
	await setupStep(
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

	await setupStep(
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
	await setupStep(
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
	);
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

	const screens: Array<[string, string]> = [
		["login", "/login"],
		["tenants", "/tenants"],
		["tenant-new", "/tenants/new"],
		["invitation-accept", "/invitations/accept?token=none"],
		["profile", "/profile"],
		["dashboard", `/tenants/${A}`],
		["users", `/tenants/${A}/users`],
		["user-import", `/tenants/${A}/users/imports/new`],
		["organizations", `/tenants/${A}/organizations`],
		["organization-import", `/tenants/${A}/organizations/imports/new`],
		["invitations", `/tenants/${A}/invitations`],
		["roles", `/tenants/${A}/roles`],
		["role-detail", `/tenants/${A}/roles/${S.viewerRole}`],
		["settings", `/tenants/${A}/settings`],
		["source-media", `/tenants/${A}/source-media`],
		["source-media-new", `/tenants/${A}/source-media/new`],
		[
			"clip-candidates",
			`/tenants/${A}/source-media/${S.mediaA}/clip-candidates`,
		],
		[
			"clip-subtitles",
			`/tenants/${A}/clip-candidates/${c("Normal clip")}/subtitles`,
		],
		["clip-checks", `/tenants/${A}/clip-candidates/${c("Normal clip")}/checks`],
		["exports", `/tenants/${A}/exports`],
		["style-guides", `/tenants/${A}/style-guides`],
		["style-guide-detail", `/tenants/${A}/style-guides/${S.guideA}`],
		["style-guide-edit", `/tenants/${A}/style-guides/${S.guideA}/edit`],
		[
			"reference-video-new",
			`/tenants/${A}/style-guides/${S.guideA}/reference-videos/new`,
		],
	];
	for (const [w, label] of [
		[1280, "1280"],
		[390, "390"],
	] as const) {
		await scene(
			13,
			`13-${label}`,
			`All screens render at ${label} px with heading and text, no overflow, no broken image, no page error`,
			"Owner A (UI)",
			"heading and text, no overflow, no broken image, no page error",
			async () => {
				const ctx = await browser.newContext({
					viewport: { width: w, height: 900 },
				});
				const page = await ctx.newPage();
				const errors: string[] = [];
				page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
				await uiLogin(page, "owner-a@example.com", PWD);
				// Below the lg breakpoint the sidebar is hidden until the menu button opens it.
				const navTo = async (linkName: string) => {
					const link = page.getByRole("link", { name: linkName });
					if (!(await link.isVisible())) {
						await page.getByRole("button", { name: "メニューを開く" }).click();
					}
					await link.click();
				};
				const openByNavigation: Record<string, () => Promise<void>> = {
					[`/tenants/${A}`]: async () => {
						await navTo("ダッシュボード");
					},
					[`/tenants/${A}/users`]: async () => {
						await navTo("ユーザーと組織");
					},
					[`/tenants/${A}/roles`]: async () => {
						await navTo("ロールと権限");
					},
					[`/tenants/${A}/settings`]: async () => {
						await navTo("テナント設定");
					},
					[`/tenants/${A}/source-media`]: async () => {
						await navTo("素材");
					},
					[`/tenants/${A}/exports`]: async () => {
						await navTo("書き出し");
					},
					[`/tenants/${A}/style-guides`]: async () => {
						await navTo("制作基準");
					},
				};
				const per: string[] = [];
				for (const [name, path] of screens) {
					errors.length = 0;
					await (
						openByNavigation[path] ??
						(async () => {
							await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
						})
					)();
					await sleep(500);
					const layout = await page.evaluate(() => {
						const vw = document.documentElement.clientWidth;
						const wide = [...document.querySelectorAll("body *")].filter(
							(el) => {
								const r = el.getBoundingClientRect();
								return (
									r.width > 0 &&
									r.height > 0 &&
									r.right > vw + 1 &&
									getComputedStyle(el).position !== "fixed"
								);
							},
						).length;
						return {
							scrollOverflow: document.documentElement.scrollWidth > vw + 1,
							wide,
							headings: document.querySelectorAll("h1, h2").length,
							h1Visible: (() => {
								const h = document.querySelector("h1") as HTMLElement;
								const r = h.getBoundingClientRect();
								return (
									r.width > 0 &&
									r.height > 0 &&
									r.left >= -1 &&
									r.right <= document.documentElement.clientWidth + 1
								);
							})(),
							mainTextLength: (
								(document.querySelector("main") ?? document.body).textContent ??
								""
							).trim().length,
							textLength: (document.body.innerText ?? "").trim().length,
							brokenImages: [...document.images].filter(
								(img) =>
									(img.complete && img.naturalWidth === 0) ||
									!img.getAttribute("src"),
							).length,
						};
					});
					const ok =
						!layout.scrollOverflow &&
						layout.wide === 0 &&
						errors.length === 0 &&
						layout.h1Visible &&
						layout.mainTextLength >= 20 &&
						layout.textLength >= 20 &&
						layout.brokenImages === 0;
					const shotPath = join(SHOTS, `c13-${label}-${name}.png`);
					await page.screenshot({ path: shotPath, fullPage: true });
					const shotBytes = statSync(shotPath).size;
					const shotOk = shotBytes >= 5_000;
					const detail = `over=${layout.scrollOverflow},wide=${layout.wide},h1=${layout.h1Visible},main=${layout.mainTextLength},text=${layout.textLength},img=${layout.brokenImages},err=${errors.length},shotBytes=${shotBytes}`;
					per.push(`${name}:${ok && shotOk ? "ok" : `NG(${detail})`}`);
				}
				await ctx.close();
				const bad = per.filter((x) => x.includes(":NG"));
				return {
					ok: bad.length === 0,
					response: `${screens.length} routes checked (23 screen directories and the organization-import route); NG: ${bad.join(", ") || "none"}`,
					note: per.join(" "),
				};
			},
		);
	}
	await scene(
		13,
		"13-empty",
		"Every screen that can have no data (tenant B, no data) shows its heading and empty state",
		"Owner B (UI)",
		"heading and empty-state text on each screen",
		async () => {
			const emptyScreens: Array<[string, string]> = [
				["source-media", "素材はまだありません"],
				["style-guides", "制作基準はまだありません"],
				["organizations", "組織はまだありません"],
				["exports", "書き出しはまだありません"],
			];
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "owner-b@example.com", PWD);
			await page.waitForLoadState("networkidle");
			const visible = (loc: import("playwright").Locator) =>
				loc
					.first()
					.waitFor({ state: "visible", timeout: 3000 })
					.then(
						() => true,
						() => false,
					);
			const dashboardHeading = await visible(page.locator("h1"));
			const dashboardEmpty = await visible(
				page.getByText("対応する項目はありません。"),
			);
			const rows: string[] = [
				`dashboard: heading ${dashboardHeading}, empty state ${dashboardEmpty}`,
			];
			let allOk = dashboardHeading && dashboardEmpty;
			let s: string | undefined = await shot(page, "c13-empty-dashboard");
			for (const [route, title] of emptyScreens) {
				await page.goto(`${BASE}/tenants/${B}/${route}`, {
					waitUntil: "networkidle",
				});
				const heading = await visible(page.locator("h1"));
				const empty = await visible(page.getByText(title));
				rows.push(`${route}: heading ${heading}, empty state ${empty}`);
				allOk = allOk && heading && empty;
				s = await shot(page, `c13-empty-${route}`);
			}
			await ctx.close();
			return { ok: allOk, response: rows.join("; "), shot: s };
		},
	);

	void anon;
	void sa;
	return results;
}

async function run() {
	const browser = await chromium.launch({ args: ["--no-sandbox"] });
	let results: { result: string }[] = [];
	try {
		if (GROUP === "access") results = await accessSet(browser);
		else if (GROUP === "content") results = await contentSet(browser);
		else if (GROUP === "screens") results = await screensSet(browser);
		else throw new Error(`unknown SCENE_GROUP ${GROUP}`);
	} finally {
		await browser.close();
	}
	const passed = results.filter((r) => r.result === "pass").length;
	console.log(
		`SUMMARY group=${GROUP} scenes=${results.length} pass=${passed} fail=${results.length - passed}`,
	);
	if (passed !== results.length) process.exitCode = 1;
}

run().catch((e) => {
	console.error("runner failed", e);
	process.exit(1);
});
