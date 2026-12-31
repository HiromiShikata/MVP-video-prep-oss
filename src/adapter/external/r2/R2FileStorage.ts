import type { FileStorage } from "../../../domain/usecase/adapter-interface/external/FileStorage";
export class R2FileStorage implements FileStorage {
	constructor(private readonly bucket: R2Bucket) {}
	async put(k: string, b: Uint8Array) {
		await this.bucket.put(k, b);
	}
	async get(k: string) {
		const o = await this.bucket.get(k);
		return o ? new Uint8Array(await o.arrayBuffer()) : null;
	}
	async delete(k: string) {
		await this.bucket.delete(k);
	}
	async createMultipartUpload(k: string) {
		return (await this.bucket.createMultipartUpload(k)).uploadId;
	}
	async uploadPart(k: string, u: string, n: number, b: Uint8Array) {
		return (await this.bucket.resumeMultipartUpload(k, u).uploadPart(n, b))
			.etag;
	}
	async completeMultipartUpload(
		k: string,
		u: string,
		p: readonly { partNumber: number; etag: string }[],
	) {
		await this.bucket
			.resumeMultipartUpload(k, u)
			.complete(p.map((x) => ({ partNumber: x.partNumber, etag: x.etag })));
	}
	async abortMultipartUpload(k: string, u: string) {
		await this.bucket.resumeMultipartUpload(k, u).abort();
	}
	async head(k: string) {
		const o = await this.bucket.head(k);
		return o ? { size: o.size } : null;
	}
	async openStream(
		k: string,
		range: { offset: number; length: number } | null,
	) {
		const o = await this.bucket.get(
			k,
			range
				? { range: { offset: range.offset, length: range.length } }
				: undefined,
		);
		return o?.body ?? null;
	}
}
