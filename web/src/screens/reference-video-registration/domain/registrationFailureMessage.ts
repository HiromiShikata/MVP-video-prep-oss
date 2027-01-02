import { ApiError } from "../../../api/apiClient";
import { uploadRefusalMessage } from "../../source-media-registration/domain/uploadLimits";

export const registrationFailureMessage = (error: unknown): string => {
	if (error instanceof ApiError) {
		const refusal = uploadRefusalMessage(error.code);
		if (refusal !== null) return refusal;
	}
	if (error instanceof ApiError && error.status === 0) {
		return "通信できませんでした。時間をおいて再度お試しください。";
	}
	return "参考動画を登録できませんでした。ファイルと尺を確認して再度お試しください。";
};
