import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebCryptoPasswordHasher } from "../src/adapter/external/WebCryptoPasswordHasher";
import {
	createTestD1Database,
	type TestD1Database,
} from "../src/adapter/repository/d1/createTestD1Database";
import {
	buildFirstSuperAdminSql,
	wranglerTargetFlag,
	superAdminTargetFrom,
} from "./createFirstSuperAdmin";

let testDatabase: TestD1Database;

beforeAll(async () => {
	testDatabase = await createTestD1Database();
});

afterAll(async () => {
	await testDatabase.dispose();
});

const input = (email: string) => ({
	email,
	name: "Admin O'Neil",
	passwordHash: "pbkdf2-sha256$1$00$00",
	userId: `user-${email}`,
	userRoleId: `user-role-${email}`,
	superAdminRoleId: "role-super-admin",
});

describe("buildFirstSuperAdminSql", () => {
	it("creates one SuperAdmin user, its role and the link, and stores only the password hash", async () => {
		const hash = await new WebCryptoPasswordHasher().hash("admin-password-1");
		await testDatabase.db.batch(
			buildFirstSuperAdminSql({
				...input("first@example.com"),
				passwordHash: hash,
			})
				.split(";\n")
				.map((statement) => statement.trim())
				.filter((statement) => statement !== "")
				.map((statement) => testDatabase.db.prepare(statement)),
		);
		const user = await testDatabase.db
			.prepare(
				"SELECT email, name, account_kind, password_hash FROM users WHERE email = ?",
			)
			.bind("first@example.com")
			.first<{
				email: string;
				name: string;
				account_kind: string;
				password_hash: string;
			}>();
		expect(user).toEqual({
			email: "first@example.com",
			name: "Admin O'Neil",
			account_kind: "superAdmin",
			password_hash: hash,
		});
		const link = await testDatabase.db
			.prepare(
				"SELECT r.kind AS kind FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?",
			)
			.bind("user-first@example.com")
			.first<{ kind: string }>();
		expect(link?.kind).toBe("superAdmin");
	});

	it("refuses to create a second user with the same email", async () => {
		const statements = buildFirstSuperAdminSql(input("first@example.com"))
			.split(";\n")
			.map((statement) => statement.trim())
			.filter((statement) => statement !== "");
		await expect(
			testDatabase.db.batch(
				statements.map((statement) => testDatabase.db.prepare(statement)),
			),
		).rejects.toThrow();
	});
});

describe("superAdminTargetFrom", () => {
	it.each([
		{
			name: "no argument writes to the local database",
			args: [],
			expected: "local",
		},
		{
			name: "--remote writes to the published database",
			args: ["--remote"],
			expected: "remote",
		},
	] as const)("$name", ({ args, expected }) => {
		expect(superAdminTargetFrom(args)).toBe(expected);
	});

	it.each([
		{ name: "an unknown option", args: ["--local-only"] },
		{ name: "--local, which is the default", args: ["--local"] },
		{ name: "--remote with another argument", args: ["--remote", "--force"] },
	])("refuses $name instead of guessing the database", ({ args }) => {
		expect(() => superAdminTargetFrom(args)).toThrow();
	});

	it.each([
		{ target: "local", flag: "--local" },
		{ target: "remote", flag: "--remote" },
	] as const)("passes $flag to wrangler for $target", ({ target, flag }) => {
		expect(wranglerTargetFlag(target)).toBe(flag);
	});
});
