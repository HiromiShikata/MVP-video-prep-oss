/**
 * Reads a part body into memory only while it stays within `maxBytes`.
 * A declared Content-Length over the limit is refused before the body is read;
 * otherwise the bytes are counted as they arrive and the read stops at the first byte over the limit.
 * Returns null when the body is over the limit.
 */
export const readUploadPartBody = async (
	request: Request,
	maxBytes: number,
): Promise<Uint8Array | null> => {
	const declared = request.headers.get("content-length");
	if (declared !== null && Number(declared) > maxBytes) return null;
	if (request.body === null) return new Uint8Array(0);
	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.byteLength;
		if (total > maxBytes) {
			await reader.cancel();
			return null;
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return bytes;
};
