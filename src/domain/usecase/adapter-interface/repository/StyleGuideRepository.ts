import type { StyleGuide } from "../../../entity/styleGuide";
import type { StyleGuideRule } from "../../../entity/styleGuideRule";

export interface StyleGuideRepository {
	findById(tenantId: string, styleGuideId: string): Promise<StyleGuide | null>;
	findRules(styleGuideId: string): Promise<readonly StyleGuideRule[]>;
	save(styleGuide: StyleGuide): Promise<void>;
	saveRule(rule: StyleGuideRule): Promise<void>;
}
