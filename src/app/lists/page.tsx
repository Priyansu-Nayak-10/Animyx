import { permanentRedirect } from 'next/navigation';

export default function ListsRedirectPage() {
  permanentRedirect('/library?tab=lists');
}
