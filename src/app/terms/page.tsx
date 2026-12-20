import { LegalPageView } from '@/components/views/LegalPageView';
import { getTermsDoc } from '@/lib/legal';

export default function TermsPage() {
  return <LegalPageView doc={getTermsDoc()} />;
}
