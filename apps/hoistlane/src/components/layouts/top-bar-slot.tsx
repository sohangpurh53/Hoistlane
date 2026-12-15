import { createContext, useContext } from "react";
import { createPortal } from "react-dom";

const TopBarSlotContext = createContext<HTMLElement | null>(null);

export const TopBarSlotProvider = TopBarSlotContext.Provider;

/**
 * Lets a page put its own breadcrumb into the shared top bar. Pages render it where
 * their data lives, and the portal moves it into the shell header.
 */
export function TopBarBreadcrumb({ children }: { children: React.ReactNode }) {
	const slot = useContext(TopBarSlotContext);
	if (!slot) return null;
	return createPortal(children, slot);
}
