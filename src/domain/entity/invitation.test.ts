import { describe, expect, it } from "vitest";
import {
	type Invitation,
	judgeInvitationAcceptance,
	resolveInvitationState,
} from "./invitation";

const base: Invitation = {
	id: "invitation-1",
	tenantId: "tenant-1",
	email: "invitee@example.com",
	tokenHash: "hash-1",
	expiresAt: "2026-01-08T00:00:00Z",
	cancelledAt: null,
	usedAt: null,
};
const beforeExpiry = "2026-01-07T23:59:59Z";
const atExpiry = "2026-01-08T00:00:00Z";

const cases: readonly {
	name: string;
	invitation: Invitation;
	now: string;
	expectedState: string;
}[] = [
	{
		name: "before expiry and not used or cancelled",
		invitation: base,
		now: beforeExpiry,
		expectedState: "valid",
	},
	{
		name: "at the expiry instant",
		invitation: base,
		now: atExpiry,
		expectedState: "expired",
	},
	{
		name: "after expiry",
		invitation: base,
		now: "2026-02-01T00:00:00Z",
		expectedState: "expired",
	},
	{
		name: "cancelled before expiry",
		invitation: { ...base, cancelledAt: "2026-01-02T00:00:00Z" },
		now: beforeExpiry,
		expectedState: "cancelled",
	},
	{
		name: "used before expiry",
		invitation: { ...base, usedAt: "2026-01-02T00:00:00Z" },
		now: beforeExpiry,
		expectedState: "used",
	},
	{
		name: "used and cancelled, reported as used",
		invitation: {
			...base,
			usedAt: "2026-01-02T00:00:00Z",
			cancelledAt: "2026-01-03T00:00:00Z",
		},
		now: beforeExpiry,
		expectedState: "used",
	},
	{
		name: "used after expiry, reported as used",
		invitation: { ...base, usedAt: "2026-01-02T00:00:00Z" },
		now: atExpiry,
		expectedState: "used",
	},
];

describe("invitation state", () => {
	it("derives the state from usage, cancellation and expiry in that order", () => {
		const results = cases.map((c) => {
			const state = resolveInvitationState(c.invitation, c.now);
			return { name: c.name, state: state.ok ? state.value : null };
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, state: c.expectedState })),
		);
	});

	it("rejects an invitation or current time that is not a UTC timestamp", () => {
		const cases = [
			{
				name: "current time without an offset",
				invitation: base,
				now: "2026-01-07T23:59:59",
			},
			{
				name: "expiry with an offset",
				invitation: { ...base, expiresAt: "2026-01-08T09:00:00+09:00" },
				now: beforeExpiry,
			},
		];
		const results = cases.map((c) => {
			const state = resolveInvitationState(c.invitation, c.now);
			return { name: c.name, reason: state.ok ? null : state.error.reason };
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, reason: "not_utc_timestamp" })),
		);
	});

	it("accepts only a valid invitation and rejects the others with their state", () => {
		const results = cases.map((c) => {
			const result = judgeInvitationAcceptance(c.invitation, c.now);
			return {
				name: c.name,
				reason: result.ok ? "accepted" : result.error.reason,
			};
		});
		expect(results).toEqual(
			cases.map((c) => ({
				name: c.name,
				reason: c.expectedState === "valid" ? "accepted" : c.expectedState,
			})),
		);
	});
});
