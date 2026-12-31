export interface FileStorage {
	put(fileKey: string, bytes: Uint8Array): Promise<void>;
	get(fileKey: string): Promise<Uint8Array | null>;
	delete(fileKey: string): Promise<void>;
	createMultipartUpload(fileKey: string): Promise<string>;
	uploadPart(
		fileKey: string,
		storageUploadId: string,
		partNumber: number,
		bytes: Uint8Array,
	): Promise<string>;
	completeMultipartUpload(
		fileKey: string,
		storageUploadId: string,
		parts: readonly { partNumber: number; etag: string }[],
	): Promise<void>;
	abortMultipartUpload(fileKey: string, storageUploadId: string): Promise<void>;
}
