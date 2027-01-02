import type { TokenHasher } from "../../domain/usecase/adapter-interface/external/TokenHasher";

export class WebCryptoTokenHasher implements TokenHasher {
	async hash(token: string): Promise<string> {
		const digest = await crypto.subtle.digest(
			"SHA-256",
			new TextEncoder().encode(token),
		);
		return Array.from(new Uint8Array(digest), (byte) =>
			byte.toString(16).padStart(2, "0"),
		).join("");
	}
}
