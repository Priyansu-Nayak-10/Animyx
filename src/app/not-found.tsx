import { Compass } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[55vh] max-w-lg items-center justify-center py-8">
      <div className="w-full">
        <EmptyState
          icon={Compass}
          title="Page not found"
          message="The anime or page you're looking for doesn't exist or may have moved."
          actionLabel="Back to Home"
          actionHref="/"
        />
      </div>
    </div>
  );
}
