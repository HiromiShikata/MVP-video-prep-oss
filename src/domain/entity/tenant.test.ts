import { describe, expect, it } from "vitest";
import {
	createTenant,
	maximumSourceMediaRetentionDays,
	type TenantInput,
} from "./tenant";

const base: TenantInput = {
	id: "tenant-1",
	name: "Tenant 1",
	sourceMediaRetentionDays: 30,
	createdAt: "2026-01-01T00:00:00Z",
};

const cases: readonly {
	name: string;
	input: TenantInput;
	expectedReason: string | null;
}[] = [
	{ name: "valid tenant", input: base, expectedReason: null },
	{
		name: "blank name",
		input: { ...base, name: "   " },
		expectedReason: "name_empty",
	},
	{
		name: "zero retention days",
		input: { ...base, sourceMediaRetentionDays: 0 },
		expectedReason: "retention_days_not_positive_integer",
	},
	{
		name: "fractional retention days",
		input: { ...base, sourceMediaRetentionDays: 1.5 },
		expectedReason: "retention_days_not_positive_integer",
	},
	{
		name: "retention days at the maximum",
		input: {
			...base,
			sourceMediaRetentionDays: maximumSourceMediaRetentionDays,
		},
		expectedReason: null,
	},
	{
		name: "retention days above the maximum",
		input: {
			...base,
			sourceMediaRetentionDays: maximumSourceMediaRetentionDays + 1,
		},
		expectedReason: "retention_days_too_large",
	},
];

describe("createTenant", () => {
	it("creates an active tenant or reports the first invalid field", () => {
		const results = cases.map((c) => {
			const result = createTenant(c.input);
			return {
				name: c.name,
				reason: result.ok ? null : result.error.reason,
				status: result.ok ? result.value.status : null,
			};
		});
		expect(results).toEqual(
			cases.map((c) => ({
				name: c.name,
				reason: c.expectedReason,
				status: c.expectedReason === null ? "active" : null,
			})),
		);
	});
});
