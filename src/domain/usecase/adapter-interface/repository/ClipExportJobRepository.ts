import type { ClipExportJob } from "../../../entity/clipExportJob";

export interface ClipExportJobRepository {
	save(job: ClipExportJob): Promise<unknown>;
	findById(tenantId: string, id: string): Promise<ClipExportJob | null>;
	findAll(tenantId: string): Promise<readonly ClipExportJob[]>;
}
