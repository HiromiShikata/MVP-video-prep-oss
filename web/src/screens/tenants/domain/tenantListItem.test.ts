import { describe, expect, it } from "vitest";
import { tenantStatusBadge, type TenantStatus } from "./tenantListItem";

describe("tenantStatusBadge", () => {
	it.each<{ status: TenantStatus; tone: string; label: string }>([
		{ status: "active", tone: "success", label: "有効" },
		{ status: "suspended", tone: "neutral", label: "停止中" },
	])("$status is shown as $label", ({ status, tone, label }) => {
		expect(tenantStatusBadge(status)).toEqual({ tone, label });
	});
});
