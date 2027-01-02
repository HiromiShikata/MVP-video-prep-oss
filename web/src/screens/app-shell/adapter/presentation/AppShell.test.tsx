import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppShell } from "./AppShell";

const baseProps = {
	productName: "StyleCut",
	navigationItems: [
		{ key: "dashboard", label: "ダッシュボード", href: "/", isCurrent: true },
	],
	tenantName: "Tenant",
	tenantsHref: null,
	isSuperAdmin: false,
	userName: "Member",
	userMenuItems: [],
	isSidebarOpen: false,
	onToggleSidebar: () => {},
	onCloseSidebar: () => {},
	children: "内容",
};

describe("AppShell", () => {
	it("defines the shared page horizontal padding once", () => {
		const markup = renderToStaticMarkup(<AppShell {...baseProps} />);
		expect(markup).toContain("px-4");
		expect(markup).not.toContain("p-6 pb-24");
	});
	it("reserves the height of the bottom bar, not a fixed guess", () => {
		const markup = renderToStaticMarkup(<AppShell {...baseProps} />);
		expect(markup).toContain("padding-bottom:24px");
		expect(markup).not.toContain("pb-24");
	});
});
