/** The ids after `id` is checked or unchecked, keeping the order of the list. */
export const toggleSelectedId = (
	selectedIds: ReadonlyArray<string>,
	id: string,
): ReadonlyArray<string> =>
	selectedIds.includes(id)
		? selectedIds.filter((selectedId) => selectedId !== id)
		: [...selectedIds, id];

/** The names of the ids that the options know; unknown ids are left out. */
export const namesOfIds = (
	ids: ReadonlyArray<string>,
	options: ReadonlyArray<{ id: string; name: string }>,
): ReadonlyArray<string> =>
	ids.flatMap((id) => {
		const option = options.find((candidate) => candidate.id === id);
		return option === undefined ? [] : [option.name];
	});
