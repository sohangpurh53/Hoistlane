import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
	BookIcon,
	ChevronsUpDown,
	LogOut,
	Monitor,
	Moon,
	Smartphone,
	Sun,
	User,
} from "lucide-react";
import { useTheme } from "next-themes";
import { resetPostHog } from "~/components/shared/analytics";
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { authClient } from "~/lib/auth-client";
import { getFallbackAvatarInitials } from "~/lib/utils";
import { api } from "~/utils/api";
import { SidebarMenuButton } from "../ui/sidebar";

const DOCS_URL = "https://github.com/sohangpurh53/Hoistlane#readme";

export const UserNav = () => {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { data } = api.user.get.useQuery();
	const { theme, setTheme } = useTheme();

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<SidebarMenuButton
					size="lg"
					className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
				>
					<Avatar className="h-8 w-8 rounded-lg">
						<AvatarImage
							className="object-cover"
							src={data?.user?.image || ""}
							alt={data?.user?.image || ""}
						/>
						<AvatarFallback className="rounded-lg">
							{getFallbackAvatarInitials(
								`${data?.user?.firstName} ${data?.user?.lastName}`.trim(),
							)}
						</AvatarFallback>
					</Avatar>
					<div className="grid flex-1 text-left text-sm leading-tight transition-opacity duration-200 ease-linear group-data-[collapsible=icon]:opacity-0">
						<span className="truncate font-semibold group-data-[collapsible=icon]:text-clip">
							Account
						</span>
						<span className="truncate text-xs group-data-[collapsible=icon]:text-clip">
							{data?.user?.email}
						</span>
					</div>
					<ChevronsUpDown className="ml-auto size-4 transition-opacity duration-200 ease-linear group-data-[collapsible=icon]:opacity-0" />
				</SidebarMenuButton>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
				side="bottom"
				align="end"
				sideOffset={4}
			>
				<DropdownMenuLabel className="flex flex-col">
					My Account
					<span className="truncate text-xs font-normal text-muted-foreground">
						{data?.user?.email}
					</span>
				</DropdownMenuLabel>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem asChild>
						<Link to="/dashboard/settings/profile">
							<User aria-hidden />
							Profile
						</Link>
					</DropdownMenuItem>
					<DropdownMenuItem asChild>
						<Link to="/dashboard/settings/sessions">
							<Smartphone aria-hidden />
							Sessions
						</Link>
					</DropdownMenuItem>
					<DropdownMenuItem asChild>
						<a href={DOCS_URL} target="_blank" rel="noopener noreferrer">
							<BookIcon aria-hidden />
							Docs
						</a>
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
					Theme
				</DropdownMenuLabel>
				<DropdownMenuRadioGroup
					value={theme ?? "system"}
					onValueChange={setTheme}
				>
					<DropdownMenuRadioItem value="light">
						<Sun aria-hidden />
						Light
					</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="dark">
						<Moon aria-hidden />
						Dark
					</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="system">
						<Monitor aria-hidden />
						System
					</DropdownMenuRadioItem>
				</DropdownMenuRadioGroup>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					className="cursor-pointer"
					onClick={async () => {
						await authClient.signOut();
						resetPostHog();
						queryClient.clear();
						await navigate({ to: "/" });
					}}
				>
					<LogOut aria-hidden />
					Log out
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
};
