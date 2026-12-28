import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="page">
      <h1 className="title text-4xl">Not found</h1>
      <p className="mt-3 text-lg">That page doesn&apos;t exist.</p>
      <Link
        href="/"
        className="btn btn-main mt-6"
      >
        Go home
      </Link>
    </div>
  );
}
