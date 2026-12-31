import { ApiError } from "../../../api/apiClient";

export const LOGIN_REQUIRED_MESSAGE =
	"メールアドレスとパスワードを入力してください。";

/** The message shown for a failed sign-in, decided from the API's answer. */
export const loginFailureMessage = (error: unknown): string => {
	if (!(error instanceof ApiError)) {
		return "ログインできませんでした。時間をおいて再度お試しください。";
	}
	if (error.status === 0) {
		return "通信できませんでした。時間をおいて再度お試しください。";
	}
	if (error.code === "too_many_sign_in_attempts") {
		return "連続して失敗したため、15分間ログインできません。時間をおいて再度お試しください。";
	}
	if (error.status === 401 || error.code === "invalid_credentials") {
		return "メールアドレスかパスワードが正しくありません。";
	}
	return "ログインできませんでした。時間をおいて再度お試しください。";
};
