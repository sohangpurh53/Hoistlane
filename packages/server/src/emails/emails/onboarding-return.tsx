import {
	Body,
	Button,
	Container,
	Head,
	Heading,
	Hr,
	Html,
	Img,
	Link,
	Preview,
	Section,
	Tailwind,
	Text,
} from "@react-email/components";
import { emailTailwindConfig } from "../tailwind-config";

export type TemplateProps = {
	userName: string;
	returnUrl: string;
	providers: { name: string; url: string; offer?: string }[];
};

export const OnboardingReturnEmail = ({
	userName = "User",
	returnUrl = "http://localhost:3000/dashboard/home",
	providers = [
		{
			name: "Hostinger",
			url: "https://www.hostinger.com/vps-hosting",
			offer: "20% discount",
		},
		{ name: "Hetzner", url: "https://www.hetzner.com/cloud" },
		{ name: "Contabo", url: "https://contabo.com/en/vps/" },
		{
			name: "DigitalOcean",
			url: "https://www.digitalocean.com",
			offer: "$200 credits",
		},
	],
}: TemplateProps) => {
	const previewText = "Connecting a server takes about 2 minutes";

	return (
		<Html>
			<Head />
			<Preview>{previewText}</Preview>
			<Tailwind config={emailTailwindConfig}>
				<Body className="bg-[#f4f4f5] my-auto mx-auto font-sans">
					<Container className="my-[40px] mx-auto max-w-[520px]">
						<Section className="bg-[#09090b] rounded-t-xl px-[40px] py-[32px] text-center">
							<Img
								src="https://raw.githubusercontent.com/sohangpurh53/Hoistlane/main/apps/hoistlane/public/logo-dark.png"
								width="220"
								height="44"
								alt="Hoistlane"
								className="my-0 mx-auto"
							/>
						</Section>

						<Section className="bg-white px-[40px] py-[32px]">
							<Heading className="text-[#09090b] text-[22px] font-semibold m-0 mb-[8px]">
								Connect your server to start deploying
							</Heading>
							<Text className="text-[#71717a] text-[14px] leading-[22px] m-0 mb-[24px]">
								Hello {userName}, you created a Hoistlane account but haven't
								connected a server yet. When you're ready, connecting one takes
								about 2 minutes: run one command on the server, and Hoistlane
								does the rest.
							</Text>

							<Section className="text-center mb-[24px]">
								<Button
									href={returnUrl}
									className="bg-[#09090b] rounded-lg text-white text-[14px] font-semibold no-underline text-center px-[24px] py-[12px]"
								>
									Continue setup
								</Button>
							</Section>

							<Section className="border border-solid border-[#e4e4e7] rounded-lg px-[20px] py-[16px] mb-[24px]">
								<Text className="text-[#09090b] text-[14px] font-semibold m-0 mb-[4px]">
									Still need a server?
								</Text>
								<Text className="text-[#71717a] text-[13px] leading-[20px] m-0 mb-[8px]">
									Any VPS with Ubuntu or Debian, 2 GB of RAM or more and 30 GB
									of disk works. These four work well with Hoistlane:
								</Text>
								{providers.map((provider) => (
									<Text
										key={provider.name}
										className="text-[13px] leading-[20px] m-0"
									>
										<Link
											href={provider.url}
											className="text-[#09090b] underline"
										>
											{provider.name}
										</Link>
										{provider.offer && (
											<span className="text-[#166534]">
												{" "}
												· {provider.offer}
											</span>
										)}
									</Text>
								))}
							</Section>

							<Hr className="border-[#e4e4e7] my-[24px]" />

							<Text className="text-[#a1a1aa] text-[12px] leading-[18px] m-0">
								You're receiving this because you created a Hoistlane Cloud
								account and haven't connected a server yet.
							</Text>
						</Section>

						<Section className="bg-[#fafafa] rounded-b-xl px-[40px] py-[24px] text-center border-t border-solid border-[#e4e4e7]">
							<Text className="text-[#a1a1aa] text-[12px] leading-[18px] m-0">
								This is an automated email from{" "}
								<Link
									href="https://github.com/sohangpurh53/Hoistlane"
									className="text-[#71717a] underline"
								>
									Hoistlane
								</Link>
								. Need help? Open an issue on{" "}
								<Link
									href="https://github.com/sohangpurh53/Hoistlane/issues"
									className="text-[#71717a] underline"
								>
									GitHub Issues
								</Link>
								.
							</Text>
						</Section>
					</Container>
				</Body>
			</Tailwind>
		</Html>
	);
};

export default OnboardingReturnEmail;
