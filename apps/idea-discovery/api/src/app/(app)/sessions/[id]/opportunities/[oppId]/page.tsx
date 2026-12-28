import { OpportunityDetail } from "~/components/discovery/opportunity-detail";

export default async function OpportunityPage({
  params,
}: {
  params: Promise<{ id: string; oppId: string }>;
}) {
  const { id, oppId } = await params;
  return <OpportunityDetail key={`${id}/${oppId}`} sessionId={id} opportunityId={oppId} />;
}
