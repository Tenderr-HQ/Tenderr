import CommunitiesHub from "@/components/communities/v2/hub";
import CommunityList from "@/components/communities/community-list";

export default function CommunitiesPage() {
  return <CommunitiesHub directory={<CommunityList />} />;
}
