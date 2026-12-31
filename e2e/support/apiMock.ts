import type { Page, Route } from "@playwright/test";

export const superAdminSession = {
	user: {
		id: "user-super",
		name: "Example SuperAdmin",
		email: "super@example.com",
		displayLanguage: "ja",
		accountKind: "superAdmin",
	},
	tenant: null,
	grantedPermissions: [],
};

export const memberSession = {
	user: {
		id: "user-member",
		name: "Example Member",
		email: "member@example.com",
		displayLanguage: "ja",
		accountKind: "member",
	},
	tenant: { id: "tenant-1", name: "Example Tenant" },
	grantedPermissions: [
		{
			permissionCode: "style_guide",
			operations: ["view", "create", "edit", "delete"],
		},
		{ permissionCode: "media", operations: ["view", "create"] },
		{ permissionCode: "export", operations: ["view", "execute"] },
	],
};

export const respondJson = (route: Route, status: number, body: unknown) =>
	route.fulfill({
		status,
		contentType: "application/json",
		body: body === undefined ? "" : JSON.stringify(body),
	});

/**
 * Answers the API in the browser, so the screens run without any server. It
 * is a test harness only; the shipped code calls the real routes.
 */
export const mockApi = async (
	page: Page,
	handlers: Record<string, (route: Route) => Promise<void> | void>,
) => {
	await page.route("**/api/**", async (route) => {
		const url = new URL(route.request().url());
		const key = `${route.request().method()} ${url.pathname}`;
		const handler = handlers[key];
		if (handler === undefined) {
			await respondJson(route, 404, { error: { code: "not_found" } });
			return;
		}
		await handler(route);
	});
};
