import NotFound from './(app)/not-found';

/** For addresses that don't exist at all. Without this, Next shows a page of its own. */
export default function NoSuchPage() {
  return (
    <main className="mx-auto max-w-[28rem] pt-13">
      <NotFound />
    </main>
  );
}
