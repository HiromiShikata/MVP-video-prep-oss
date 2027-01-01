import type { ClipExportJob } from "../../../entity/clipExportJob";
import type { Timestamp } from "../../../entity/timestamp";

export interface ClipExportJobRepository {
	save(job: ClipExportJob, createdAt?: Timestamp): Promise<unknown>;
	findById(tenantId: string, id: string): Promise<ClipExportJob | null>;
	findAll(tenantId: string): Promise<readonly ClipExportJob[]>;
	findCreatedAt?(tenantId: string, id: string): Promise<Timestamp | null>;
}
