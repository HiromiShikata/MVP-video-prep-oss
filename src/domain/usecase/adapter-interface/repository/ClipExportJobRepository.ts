import type { ClipExportJob } from "../../../entity/clipExportJob";

export interface ClipExportJobRepository {
	save(input: { job: ClipExportJob; sourceMediaId: string }): Promise<void>;
}
