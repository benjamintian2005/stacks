import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="page">
      <h1 className="font-bold">Not found</h1>
      <p>That page doesn&apos;t exist.</p>
      <Link
        href="/"
        className="link"
      >
        Go home
      </Link>
    </div>
  );
}
