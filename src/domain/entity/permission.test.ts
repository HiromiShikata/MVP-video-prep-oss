import { describe, expect, it } from "vitest";
import { permissionCodes, permissionDefinitions } from "./permission";

describe("permissionDefinitions", () => {
	it("defines the seven permission ranges with their operations and scopes", () => {
		const summary = permissionCodes.map((code) => ({
			code,
			operations: permissionDefinitions[code].operations,
			visibleScopes: permissionDefinitions[code].visibleScopes,
		}));
		expect(summary).toEqual([
			{
				code: "style_guide",
				operations: ["view", "create", "edit", "delete"],
				visibleScopes: ["tenant", "organization", "own"],
			},
			{
				code: "media",
				operations: ["view", "register", "delete"],
				visibleScopes: ["tenant", "organization", "own"],
			},
			{
				code: "clip_subtitle",
				operations: ["view", "edit", "check"],
				visibleScopes: ["tenant", "organization", "own"],
			},
			{
				code: "export",
				operations: ["view", "execute"],
				visibleScopes: ["tenant", "organization", "own"],
			},
			{
				code: "user_invitation",
				operations: ["view", "import", "invite", "suspend"],
				visibleScopes: ["tenant", "organization"],
			},
			{
				code: "role_permission",
				operations: ["view", "create", "edit", "delete"],
				visibleScopes: ["tenant"],
			},
			{
				code: "tenant_setting",
				operations: ["view", "edit"],
				visibleScopes: ["tenant"],
			},
		]);
	});
});
