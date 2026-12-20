import { LegalPageView } from '@/components/views/LegalPageView';
import { getPrivacyPolicy } from '@/lib/legal';

export default function PrivacyPage() {
  return <LegalPageView doc={getPrivacyPolicy()} />;
}
