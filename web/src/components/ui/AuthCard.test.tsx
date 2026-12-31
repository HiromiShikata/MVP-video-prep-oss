import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button } from "./Button";
import { AuthCard } from "./AuthCard";

describe("AuthCard", () => {
	it("shows the product name, the title as the page heading, and the content", () => {
		const markup = renderToStaticMarkup(
			<AuthCard productName="StyleCut" title="ログイン">
				フォーム
			</AuthCard>,
		);
		expect(markup).toContain("StyleCut");
		expect(markup).toContain("<h1");
		expect(markup).toContain(">ログイン<");
		expect(markup).toContain("フォーム");
	});

	it("makes the narrow-screen action bar span the viewport", () => {
		const markup = renderToStaticMarkup(
			<AuthCard
				productName="StyleCut"
				title="ログイン"
				action={<Button>ログイン</Button>}
			>
				フォーム
			</AuthCard>,
		);
		expect(markup).toContain("fixed inset-x-0 bottom-0");
		expect(markup).toMatch(/fixed inset-x-0 bottom-0[^\"]*\bw-full\b/);
	});
});
