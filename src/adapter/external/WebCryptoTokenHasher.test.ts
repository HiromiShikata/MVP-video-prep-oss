import { describe, expect, it } from "vitest";
import { WebCryptoTokenHasher } from "./WebCryptoTokenHasher";
import { WebCryptoTokenGenerator } from "./WebCryptoTokenGenerator";

describe("WebCryptoTokenHasher", () => {
	it.each([
		{
			name: "the empty string",
			token: "",
			expected:
				"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
		},
		{
			name: "abc",
			token: "abc",
			expected:
				"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
		},
	])("hashes $name with SHA-256", async ({ token, expected }) => {
		expect(await new WebCryptoTokenHasher().hash(token)).toBe(expected);
	});

	it("generates distinct URL-safe tokens of at least 40 characters", () => {
		const generator = new WebCryptoTokenGenerator();
		const first = generator.generate();
		const second = generator.generate();
		expect(first).not.toBe(second);
		expect(first).toMatch(/^[A-Za-z0-9_-]{40,}$/);
	});
});
