import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ForbiddenState } from "./ForbiddenState";

describe("ForbiddenState", () => {
	it("shows the title and the request to the Owner", () => {
		const markup = renderToStaticMarkup(
			<ForbiddenState title="この画面を見る権限がありません" />,
		);
		expect(markup).toContain("この画面を見る権限がありません");
		expect(markup).toContain("Owner に権限の割り当てを依頼してください。");
	});
});
