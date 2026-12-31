export interface FileStorage {
	put(fileKey: string, bytes: Uint8Array): Promise<void>;
	get(fileKey: string): Promise<Uint8Array | null>;
	delete(fileKey: string): Promise<void>;
}
