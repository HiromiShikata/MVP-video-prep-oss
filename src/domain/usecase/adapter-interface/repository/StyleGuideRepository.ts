import type { StyleGuide } from "../../../entity/styleGuide";
import type { StyleGuideRule } from "../../../entity/styleGuideRule";
import type { StyleGuideReferenceVideo } from "../../../entity/styleGuideReferenceVideo";
export interface StyleGuideRepository {
	findById(tenantId: string, styleGuideId: string): Promise<StyleGuide | null>;
	findRules(styleGuideId: string): Promise<readonly StyleGuideRule[]>;
	save(styleGuide: StyleGuide): Promise<void>;
	saveRule(rule: StyleGuideRule): Promise<void>;
	findRule(
		styleGuideId: string,
		ruleId: string,
	): Promise<StyleGuideRule | null>;
	findAll(tenantId: string): Promise<readonly StyleGuide[]>;
	saveReferenceVideo(video: StyleGuideReferenceVideo): Promise<void>;
	findReferenceVideos(
		styleGuideId: string,
	): Promise<readonly StyleGuideReferenceVideo[]>;
	findReferenceVideo(
		styleGuideId: string,
		referenceVideoId: string,
	): Promise<StyleGuideReferenceVideo | null>;
	findReferenceVideoUploadSession?(
		styleGuideId: string,
		referenceVideoId: string,
	): Promise<SourceMediaUploadSession | null>;
	saveReferenceVideoUploadSession?(
		styleGuideId: string,
		referenceVideoId: string,
		session: SourceMediaUploadSession,
	): Promise<void>;
	deleteReferenceVideoUploadSession?(
		styleGuideId: string,
		referenceVideoId: string,
	): Promise<void>;
	deleteReferenceVideo?(
		styleGuideId: string,
		referenceVideoId: string,
	): Promise<void>;
}

export type SourceMediaUploadSession = {
	storageUploadId: string;
	uploadedParts: readonly {
		partNumber: number;
		etag: string;
		sizeBytes: number;
	}[];
};
