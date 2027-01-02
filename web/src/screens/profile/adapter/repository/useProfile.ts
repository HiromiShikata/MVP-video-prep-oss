import { browserApiClient } from "../../../../api/browserApiClient";
import type { SessionUser } from "../../../../session/session";

export type ProfileUpdate = {
	name: string;
	displayLanguage: "ja" | "en";
};

const profileRepository = {
	updateProfile: async (update: ProfileUpdate): Promise<SessionUser> => {
		const answer = await browserApiClient.request<{ user: SessionUser }>({
			method: "PATCH",
			path: "/api/profile",
			body: update,
		});
		return answer.user;
	},
	changePassword: (
		currentPassword: string,
		newPassword: string,
	): Promise<void> =>
		browserApiClient.request<void>({
			method: "PUT",
			path: "/api/profile/password",
			body: { currentPassword, newPassword },
		}),
};

export const useProfile = () => profileRepository;
