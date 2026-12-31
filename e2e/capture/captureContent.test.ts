import { describe, expect, it } from "vitest";
import { parseCaptureContent } from "./captureContent";

const baseContent = {
	tenantName: "Example Tenant",
	owner: {
		email: "owner@example.com",
		name: "Example Owner",
		displayLanguage: "en",
	},
	organizationNames: ["Example Head Office"],
	roles: [
		{ name: "Example Editor", organizationNames: ["Example Head Office"] },
	],
	users: [
		{
			email: "example.editor@example.com",
			name: "Example Editor",
			displayLanguage: "en",
			organizationName: "Example Head Office",
			roleName: "Example Editor",
		},
	],
	invitation: {
		email: "example.invitee@example.com",
		name: "Example Invitee",
		displayLanguage: "en",
		organizationName: "Example Head Office",
		roleName: "Example Editor",
	},
	sourceMediaName: "Example recording",
	styleGuideName: "Example Style Guide",
	rules: [{ itemCode: "duration", targetSeconds: 30 }],
	referenceClip: "neutral.mp4",
	sourceVideo: "neutral.mp4",
	transcript: [{ startSeconds: 0, endSeconds: 4, text: "Example line one" }],
	candidates: [
		{
			startSeconds: 0,
			endSeconds: 4,
			title: "Example title",
			reason: "Example reason",
			decision: "adopt",
		},
	],
	subtitles: [{ startMs: 0, endMs: 1000, text: "Example" }],
	exportFormats: ["srt"],
};

const withRolePermissions = (permissions: unknown) => ({
	...baseContent,
	roles: [{ ...baseContent.roles[0], permissions }],
});

describe("parseCaptureContent roles", () => {
	it.each<{
		name: string;
		permissions: unknown;
		expected: ReadonlyArray<unknown>;
	}>([
		{
			name: "a role without permissions has none",
			permissions: undefined,
			expected: [],
		},
		{
			name: "an empty permission list is kept empty",
			permissions: [],
			expected: [],
		},
		{
			name: "each permission keeps its code, operations and visible scope",
			permissions: [
				{
					permissionCode: "clip_subtitle",
					operations: ["view", "edit"],
					visibleScope: "organization",
				},
			],
			expected: [
				{
					permissionCode: "clip_subtitle",
					operations: ["view", "edit"],
					visibleScope: "organization",
				},
			],
		},
	])("$name", ({ permissions, expected }) => {
		const parsed = parseCaptureContent(
			withRolePermissions(permissions),
			"/content",
		);
		expect(parsed.roles[0]?.permissions).toEqual(expected);
	});

	it.each<{ name: string; permissions: unknown; message: string }>([
		{
			name: "an unknown permission code is rejected",
			permissions: [
				{
					permissionCode: "unknown",
					operations: ["view"],
					visibleScope: "tenant",
				},
			],
			message: "permissionCode",
		},
		{
			name: "an operation the permission does not have is rejected",
			permissions: [
				{
					permissionCode: "style_guide",
					operations: ["check"],
					visibleScope: "tenant",
				},
			],
			message: "operations",
		},
		{
			name: "a scope the permission does not allow is rejected",
			permissions: [
				{
					permissionCode: "role_permission",
					operations: ["view"],
					visibleScope: "own",
				},
			],
			message: "visibleScope",
		},
		{
			name: "permissions that are not a list are rejected",
			permissions: "view",
			message: "permissions",
		},
	])("$name", ({ permissions, message }) => {
		expect(() =>
			parseCaptureContent(withRolePermissions(permissions), "/content"),
		).toThrow(message);
	});
});
