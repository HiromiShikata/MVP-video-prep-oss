import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { WebCryptoPasswordHasher } from "../src/adapter/external/WebCryptoPasswordHasher";
import { normalizeEmailAddress } from "../src/domain/usecase/emailAddress";
import { judgeUserPassword } from "../src/domain/usecase/userPasswordPolicy";

// Creates the first SuperAdmin in the local D1 database, or in the published one with an explicit --remote.
// Every value comes from environment variables; the password is hashed here and never written to a file, command line or log.

export type FirstSuperAdminInput = {
	email: string;
	name: string;
	passwordHash: string;
	userId: string;
	userRoleId: string;
	superAdminRoleId: string;
};

const sqlText = (value: string): string => `'${value.replaceAll("'", "''")}'`;

// The role is inserted only when no SuperAdmin role exists yet, so the user_roles row always refers to one role.
export const buildFirstSuperAdminSql = (input: FirstSuperAdminInput): string =>
	[
		`INSERT INTO roles (id, tenant_id, name, kind) SELECT ${sqlText(input.superAdminRoleId)}, NULL, 'SuperAdmin', 'superAdmin' WHERE NOT EXISTS (SELECT 1 FROM roles WHERE kind = 'superAdmin');`,
		`INSERT INTO users (id, email, name, display_language, password_hash, account_kind) VALUES (${sqlText(input.userId)}, ${sqlText(input.email)}, ${sqlText(input.name)}, 'ja', ${sqlText(input.passwordHash)}, 'superAdmin');`,
		`INSERT INTO user_roles (id, user_id, role_id) SELECT ${sqlText(input.userRoleId)}, ${sqlText(input.userId)}, id FROM roles WHERE kind = 'superAdmin' LIMIT 1;`,
	].join("\n");

const requireEnvironment = (name: string): string => {
	const value = process.env[name];
	if (value === undefined || value.trim() === "") {
		throw new Error(`${name} is required`);
	}
	return value;
};

export type SuperAdminTarget = "local" | "remote";

// No argument means the local database. Only the exact --remote flag selects the published database.
export const superAdminTargetFrom = (
	args: readonly string[],
): SuperAdminTarget => {
	if (args.length === 0) return "local";
	if (args.length === 1 && args[0] === "--remote") return "remote";
	throw new Error(
		`Unknown arguments: ${args.join(" ")}. Pass --remote for the published database, or no argument for the local one.`,
	);
};

export const wranglerTargetFlag = (target: SuperAdminTarget): string =>
	target === "remote" ? "--remote" : "--local";

const runWrangler = (
	target: SuperAdminTarget,
	args: readonly string[],
): void => {
	execFileSync(
		"pnpm",
		["exec", "wrangler", "d1", ...args, "DB", wranglerTargetFlag(target)],
		{ stdio: "inherit" },
	);
};

const main = async (): Promise<void> => {
	const target = superAdminTargetFrom(process.argv.slice(2));
	const email = normalizeEmailAddress(
		requireEnvironment("STYLECUT_SUPER_ADMIN_EMAIL"),
	);
	if (!email.ok) {
		throw new Error("STYLECUT_SUPER_ADMIN_EMAIL is not an email address");
	}
	const name = requireEnvironment("STYLECUT_SUPER_ADMIN_NAME").trim();
	const password = judgeUserPassword(
		requireEnvironment("STYLECUT_SUPER_ADMIN_PASSWORD"),
	);
	if (!password.ok) {
		throw new Error(
			`STYLECUT_SUPER_ADMIN_PASSWORD is refused: ${password.error.reason}`,
		);
	}
	const passwordHash = await new WebCryptoPasswordHasher().hash(password.value);
	const sql = buildFirstSuperAdminSql({
		email: email.value,
		name,
		passwordHash,
		userId: crypto.randomUUID(),
		userRoleId: crypto.randomUUID(),
		superAdminRoleId: crypto.randomUUID(),
	});
	const directory = mkdtempSync(join(tmpdir(), "stylecut-first-super-admin-"));
	const sqlFile = join(directory, "first-super-admin.sql");
	try {
		writeFileSync(sqlFile, sql, { mode: 0o600 });
		runWrangler(target, ["migrations", "apply"]);
		runWrangler(target, ["execute", "--file", sqlFile]);
		console.log(
			`First SuperAdmin created in the ${target} D1 database for ${email.value}.`,
		);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

const isEntryPoint =
	process.argv[1] !== undefined &&
	import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
}
