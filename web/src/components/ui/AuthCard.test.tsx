import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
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
});
