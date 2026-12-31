import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button } from "./Button";
import { PageHeader } from "./PageHeader";

describe("PageHeader", () => {
	it("renders the breadcrumb with links for ancestors and the current page last", () => {
		const markup = renderToStaticMarkup(
			<PageHeader
				breadcrumbs={[
					{ label: "テナント", href: "/tenants" },
					{ label: "テナントを作成" },
				]}
				title="テナントを作成"
			/>,
		);
		expect(markup).toContain('aria-label="パンくず"');
		expect(markup).toContain('href="/tenants"');
		expect(markup).toContain('aria-current="page"');
		expect(markup).toContain("<h1");
	});

	it("omits the breadcrumb and the action container when they are empty", () => {
		const markup = renderToStaticMarkup(
			<PageHeader breadcrumbs={[]} title="プロフィール" />,
		);
		expect(markup).not.toContain("パンくず");
		expect(markup).not.toContain("fixed inset-x-0");
	});

	it("pins the action to the bottom on a narrow screen", () => {
		const markup = renderToStaticMarkup(
			<PageHeader
				breadcrumbs={[]}
				title="x"
				action={<button type="button">保存</button>}
			/>,
		);
		expect(markup).toContain("fixed inset-x-0 bottom-0");
		expect(markup).toContain("md:static");
	});

	it("makes the narrow-screen action bar span the viewport", () => {
		const markup = renderToStaticMarkup(
			<PageHeader breadcrumbs={[]} title="x" action={<Button>保存</Button>} />,
		);
		expect(markup).toContain("fixed inset-x-0 bottom-0");
		expect(markup).toMatch(/fixed inset-x-0 bottom-0[^\"]*\bw-full\b/);
	});
});
