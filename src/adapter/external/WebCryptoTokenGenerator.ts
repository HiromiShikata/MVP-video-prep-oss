import type { TokenGenerator } from "../../domain/usecase/adapter-interface/external/TokenGenerator";

const tokenByteLength = 32;

const toBase64Url = (bytes: Uint8Array): string => {
	let binary = "";
	for (const byte of bytes) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary)
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replace(/=+$/, "");
};

export class WebCryptoTokenGenerator implements TokenGenerator {
	generate(): string {
		return toBase64Url(crypto.getRandomValues(new Uint8Array(tokenByteLength)));
	}
}
