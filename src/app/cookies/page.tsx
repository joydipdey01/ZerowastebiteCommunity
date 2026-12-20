import { LegalPageView } from '@/components/views/LegalPageView';
import { getCookiesDoc } from '@/lib/legal';

export default function CookiesPage() {
  return <LegalPageView doc={getCookiesDoc()} />;
}
