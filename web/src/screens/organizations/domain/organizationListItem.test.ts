import { describe, expect, it } from "vitest";
import { organizationStatusBadge } from "./organizationListItem";

describe("organizationStatusBadge", () => {
	it.each([
		{ status: "active" as const, tone: "success", label: "有効" },
		{ status: "suspended" as const, tone: "neutral", label: "停止中" },
	])("$status shows $label as $tone", ({ status, tone, label }) => {
		expect(organizationStatusBadge(status)).toEqual({ tone, label });
	});
});
