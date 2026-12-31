import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Card } from "./Card";

describe("Card", () => {
	it("renders the title as a heading with the body", () => {
		const markup = renderToStaticMarkup(<Card title="基本">本文</Card>);
		expect(markup).toContain("<h2");
		expect(markup).toContain(">基本<");
		expect(markup).toContain("本文");
	});

	it("renders the footer only when one is given", () => {
		expect(renderToStaticMarkup(<Card title="基本">本文</Card>)).not.toContain(
			"justify-end",
		);
		expect(
			renderToStaticMarkup(
				<Card title="基本" footer={<button type="button">保存</button>}>
					本文
				</Card>,
			),
		).toContain("justify-end");
	});
});
