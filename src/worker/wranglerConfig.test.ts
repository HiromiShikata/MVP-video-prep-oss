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

	it("turns retention deletion on in the production environment", () => {
		const config = unstable_readConfig(
			{ config: configPath, env: "production" },
			readOptions,
		);
		expect(config.definedEnvironments).toContain("production");
		expect(config.vars.RETENTION_DELETION_ENABLED).toBe("true");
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
