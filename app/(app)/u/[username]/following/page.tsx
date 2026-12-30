import type { Metadata } from 'next';
import Connections from '@/components/Connections';

export const metadata: Metadata = { title: 'Following' };

export default async function FollowingPage({ params }: { params: Promise<{ username: string }> }) {
  return <Connections username={(await params).username} list="following" />;
}
