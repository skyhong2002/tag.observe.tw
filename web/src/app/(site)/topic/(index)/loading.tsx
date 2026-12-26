import PageSkeleton from '@/components/PageSkeleton';

// In a route group so it covers the table only: the pages for one outlet or one topic can answer
// notFound(), and a skeleton streamed above that would turn the 404 into a 200 (PageSkeleton).
export default function Loading() {
  return <PageSkeleton label="議題" />;
}
