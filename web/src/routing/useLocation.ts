import { useEffect, useState } from "react";

export type CurrentLocation = {
	pathname: string;
	search: string;
};

const readLocation = (): CurrentLocation => ({
	pathname: window.location.pathname,
	search: window.location.search,
});

/** Moves to another path inside the app without reloading the page. */
export const navigateTo = (path: string, mode: "push" | "replace" = "push") => {
	if (mode === "replace") {
		window.history.replaceState(null, "", path);
	} else {
		window.history.pushState(null, "", path);
	}
	window.dispatchEvent(new PopStateEvent("popstate"));
};

/** Tracks the browser location, including back and forward navigation. */
export function useLocation(): CurrentLocation {
	const [location, setLocation] = useState<CurrentLocation>(readLocation);

	useEffect(() => {
		const handleChange = () => setLocation(readLocation());
		window.addEventListener("popstate", handleChange);
		return () => window.removeEventListener("popstate", handleChange);
	}, []);

	return location;
}

/** The path of a same-origin link click that the app should handle itself. */
export const internalLinkPath = (anchor: HTMLAnchorElement): string | null => {
	const href = anchor.getAttribute("href");
	if (href === null || !href.startsWith("/") || href.startsWith("//")) {
		return null;
	}
	if (anchor.target !== "" && anchor.target !== "_self") {
		return null;
	}
	return href;
};
