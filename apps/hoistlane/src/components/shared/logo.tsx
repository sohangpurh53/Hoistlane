import { useTheme } from "next-themes";
import { useId } from "react";
import { cn } from "~/lib/utils";

interface Props {
	className?: string;
	logoUrl?: string;
	logoLightUrl?: string;
}

export const Logo = ({
	className = "size-14",
	logoUrl,
	logoLightUrl,
}: Props) => {
	const { resolvedTheme } = useTheme();
	// useId output contains characters (":" or "«»") that break url(#id) references
	const id = `hl${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
	const effectiveUrl =
		resolvedTheme === "light" && logoLightUrl ? logoLightUrl : logoUrl;

	if (effectiveUrl) {
		return (
			<img
				src={effectiveUrl}
				alt="Organization Logo"
				className={cn(className, "object-contain rounded-sm")}
			/>
		);
	}

	const lightId = `${id}-light`;
	const darkId = `${id}-dark`;

	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 48 48"
			fill="none"
			role="img"
			aria-label="Hoistlane"
			className={className}
		>
			<defs>
				<linearGradient
					id={lightId}
					x1="0"
					y1="0"
					x2="48"
					y2="48"
					gradientUnits="userSpaceOnUse"
				>
					<stop stopColor="#FF5A36" />
					<stop offset="1" stopColor="#E8295B" />
				</linearGradient>
				<linearGradient
					id={darkId}
					x1="0"
					y1="0"
					x2="48"
					y2="48"
					gradientUnits="userSpaceOnUse"
				>
					<stop stopColor="#FF6B47" />
					<stop offset="1" stopColor="#F0386B" />
				</linearGradient>
			</defs>
			<rect
				className="dark:hidden"
				x="1"
				y="1"
				width="46"
				height="46"
				rx="12"
				fill={`url(#${lightId})`}
			/>
			<rect
				className="hidden dark:inline"
				x="1"
				y="1"
				width="46"
				height="46"
				rx="12"
				fill={`url(#${darkId})`}
			/>
			<path
				d="M14 34V23M34 34V23M24 34V13M19 18L24 13L29 18"
				stroke="#FFFFFF"
				strokeWidth="4.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
};
