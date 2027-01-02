import { describe, expect, it } from "vitest";
import { WebCryptoPasswordHasher } from "./WebCryptoPasswordHasher";

describe("WebCryptoPasswordHasher", () => {
	it.each([
		{
			name: "the password it hashed",
			password: "correct-password-1",
			candidate: "correct-password-1",
			matches: true,
		},
		{
			name: "a different password",
			password: "correct-password-1",
			candidate: "wrong-password-1",
			matches: false,
		},
		{
			name: "a password differing only in case",
			password: "Correct-Password-1",
			candidate: "correct-password-1",
			matches: false,
		},
	])("verifies $name as $matches", async ({ password, candidate, matches }) => {
		const hasher = new WebCryptoPasswordHasher();
		const hash = await hasher.hash(password);
		expect(await hasher.verify(candidate, hash)).toBe(matches);
	});

	it.each([
		{ name: "an unknown scheme", hash: "bcrypt$100000$00$00" },
		{ name: "a non-hex salt", hash: "pbkdf2-sha256$100000$zz$00" },
		{
			name: "a truncated digest",
			hash: "pbkdf2-sha256$100000$00112233445566778899aabbccddeeff$00",
		},
		{ name: "an empty string", hash: "" },
	])("refuses a stored value that is $name", async ({ hash }) => {
		expect(
			await new WebCryptoPasswordHasher().verify("any-password-1", hash),
		).toBe(false);
	});

	it("never stores the plain password", async () => {
		const hash = await new WebCryptoPasswordHasher().hash("plain-password-1");
		expect(hash).not.toContain("plain-password-1");
	});
});
