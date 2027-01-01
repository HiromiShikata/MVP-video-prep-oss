export type SourceMediaFrame = {
	tenantId: string;
	sourceMediaId: string;
	atSeconds: number;
	fileKey: string;
};

export interface SourceMediaFrameRepository {
	save(frame: SourceMediaFrame): Promise<void>;
	findAll(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly SourceMediaFrame[]>;
}
