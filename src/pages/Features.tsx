import { ClaimList, DrawThree } from '@/components/Claims';
import { LinkButton, PageHeader } from '@/components/ui';
export default function Features() { return <><PageHeader title="Feature claims" sub="Twelve claims, each with a direct link into the working product. None needs a login, a file or an API key." actions={<LinkButton to="/project">See verification results</LinkButton>} /><div className="mb-5"><DrawThree /></div><ClaimList /></>; }
