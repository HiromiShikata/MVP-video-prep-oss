import {
	type ReactNode,
	createContext,
	useContext,
	useEffect,
	useRef,
} from "react";

/** The page's own bottom space, kept under the content when no bar is shown. */
const pageBottomSpacePx = 24;

/** The space under the content: the bar's real height on a phone, plus the page's own space. */
export const bottomBarSpacePx = (barHeightPx: number): number =>
	barHeightPx > 0 ? barHeightPx + pageBottomSpacePx : pageBottomSpacePx;

/** A phone-width bar is fixed to the bottom; from the medium breakpoint it sits in the page. */
const phoneQuery = "(max-width: 767px)";

/**
 * The height the bottom bar reports to the container that reserves space for
 * it. Zero means no reservation is needed: no bar, or the bar is in the page.
 */
export const BottomBarHeightContext = createContext<(heightPx: number) => void>(
	() => {},
);

/**
 * The page's primary action. On a phone it is pinned to the bottom of the
 * viewport and reports its real height, so the content above it is never
 * covered, whatever the number of rows.
 */
export function BottomActionBar({ children }: { children: ReactNode }) {
	const ref = useRef<HTMLDivElement>(null);
	const reportHeight = useContext(BottomBarHeightContext);
	useEffect(() => {
		const element = ref.current;
		if (element === null) {
			return;
		}
		const media = window.matchMedia(phoneQuery);
		const measure = () =>
			reportHeight(media.matches ? element.getBoundingClientRect().height : 0);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		media.addEventListener("change", measure);
		return () => {
			observer.disconnect();
			media.removeEventListener("change", measure);
			reportHeight(0);
		};
	}, [reportHeight]);
	return (
		<div
			ref={ref}
			className="fixed inset-x-0 bottom-0 z-10 w-full border-t border-border bg-background p-4 md:static md:w-auto md:border-0 md:bg-transparent md:p-0"
		>
			{children}
		</div>
	);
}
