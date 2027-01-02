export type StyleGuideNameError = "name_empty";

export const validateStyleGuideName = (
	name: string,
): StyleGuideNameError | null => (name.trim() === "" ? "name_empty" : null);

export const styleGuideNameErrorMessage: Record<StyleGuideNameError, string> = {
	name_empty: "名前を入力してください。",
};
