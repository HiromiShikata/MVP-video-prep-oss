import { fileURLToPath } from "node:url";
import { unstable_readConfig } from "wrangler";
import { describe, expect, it } from "vitest";

const configPath = fileURLToPath(
	new URL("../../wrangler.toml", import.meta.url),
);
const readOptions = { hideWarnings: true };

describe("wrangler.toml retention settings", () => {
	it("keeps retention deletion off when no environment is named", () => {
		const config = unstable_readConfig({ config: configPath }, readOptions);
		expect(config.vars.RETENTION_DELETION_ENABLED).toBe("false");
	});

	it("keeps retention deletion off in the production environment until the owner approves it", () => {
		const config = unstable_readConfig(
			{ config: configPath, env: "production" },
			readOptions,
		);
		expect(config.definedEnvironments).toContain("production");
		expect(config.vars.RETENTION_DELETION_ENABLED).toBe("false");
	});

	it('sets retention deletion to "true" in no environment', () => {
		const top = unstable_readConfig({ config: configPath }, readOptions);
		const names = top.definedEnvironments ?? [];
		expect(names).toContain("production");
		const values = [
			top.vars.RETENTION_DELETION_ENABLED,
			...names.map(
				(name) =>
					unstable_readConfig({ config: configPath, env: name }, readOptions)
						.vars.RETENTION_DELETION_ENABLED,
			),
		];
		expect(values).not.toContain("true");
	});

	it("declares the bindings and the daily trigger again in the production environment", () => {
		const config = unstable_readConfig(
			{ config: configPath, env: "production" },
			readOptions,
		);
		expect(config.definedEnvironments).toContain("production");
		expect(config.d1_databases.map((database) => database.binding)).toEqual([
			"DB",
		]);
		expect(config.r2_buckets.map((bucket) => bucket.binding)).toEqual([
			"MEDIA",
		]);
		expect(config.ai?.binding).toBe("AI");
		expect(
			config.queues.producers?.map((producer) => producer.binding),
		).toEqual(["CLIP_QUEUE"]);
		expect(config.triggers.crons).toEqual(["0 0 * * *"]);
	});
});
