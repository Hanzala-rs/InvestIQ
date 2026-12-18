export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-4xl font-bold tracking-tight">InvestIQ</h1>
      <p className="text-lg">
        Economy → sector → stock scores for the Pakistan Stock Exchange, with a
        plain explanation of why.
      </p>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Educational information, not investment advice.
      </p>
    </main>
  );
}
