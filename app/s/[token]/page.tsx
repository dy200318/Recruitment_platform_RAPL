import { ShortlistView } from "@/components/shortlist/shortlist-view";
import { getShortlistTokens } from "@/lib/data";

export function generateStaticParams() {
  return getShortlistTokens().map((token) => ({ token }));
}

export default async function ShortlistPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <ShortlistView routeToken={token} />;
}
