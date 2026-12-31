import type { PasswordHasher } from "../../domain/usecase/adapter-interface/external/PasswordHasher";

const pbkdf2Iterations = 100000;
const saltByteLength = 16;
const keyByteLength = 32;
const hashPrefix = "pbkdf2-sha256";

const toHex = (bytes: Uint8Array): string =>
	Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

const fromHex = (hex: string): Uint8Array | null => {
	if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/.test(hex)) {
		return null;
	}
	const bytes = new Uint8Array(hex.length / 2);
	for (let index = 0; index < bytes.length; index += 1) {
		bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
	}
	return bytes;
};

// Compares every byte so the time taken does not reveal how many leading bytes match.
const equalBytes = (left: Uint8Array, right: Uint8Array): boolean => {
	if (left.length !== right.length) {
		return false;
	}
	let difference = 0;
	for (let index = 0; index < left.length; index += 1) {
		difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
	}
	return difference === 0;
};

const derive = async (
	password: string,
	salt: Uint8Array,
	iterations: number,
): Promise<Uint8Array> => {
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(password),
		"PBKDF2",
		false,
		["deriveBits"],
	);
	const bits = await crypto.subtle.deriveBits(
		{ name: "PBKDF2", salt, iterations, hash: "SHA-256" },
		key,
		keyByteLength * 8,
	);
	return new Uint8Array(bits);
};

export class WebCryptoPasswordHasher implements PasswordHasher {
	async hash(password: string): Promise<string> {
		const salt = crypto.getRandomValues(new Uint8Array(saltByteLength));
		const derived = await derive(password, salt, pbkdf2Iterations);
		return [hashPrefix, pbkdf2Iterations, toHex(salt), toHex(derived)].join(
			"$",
		);
	}

	async verify(password: string, passwordHash: string): Promise<boolean> {
		const [prefix, iterationsText, saltHex, expectedHex] =
			passwordHash.split("$");
		const iterations = Number(iterationsText);
		const salt = fromHex(saltHex ?? "");
		const expected = fromHex(expectedHex ?? "");
		if (
			prefix !== hashPrefix ||
			!Number.isInteger(iterations) ||
			iterations < 1 ||
			salt === null ||
			expected === null ||
			expected.length !== keyByteLength
		) {
			return false;
		}
		const derived = await derive(password, salt, iterations);
		return equalBytes(derived, expected);
	}
}
