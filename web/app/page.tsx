import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-4xl font-bold tracking-tight">InvestIQ</h1>
      <p className="text-lg">
        Economy → sector → stock scores for the Pakistan Stock Exchange, with a
        plain explanation of why.
      </p>
      <p>
        <Link
          href="/market"
          className="font-medium text-blue-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:text-blue-300 dark:focus-visible:outline-blue-300"
        >
          Market overview
        </Link>{" "}
        ·{" "}
        <Link
          href="/sectors"
          className="font-medium text-blue-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:text-blue-300 dark:focus-visible:outline-blue-300"
        >
          Sectors
        </Link>{" "}
        ·{" "}
        <Link
          href="/screener"
          className="font-medium text-blue-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:text-blue-300 dark:focus-visible:outline-blue-300"
        >
          Screener
        </Link>{" "}
        ·{" "}
        <Link
          href="/compare"
          className="font-medium text-blue-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:text-blue-300 dark:focus-visible:outline-blue-300"
        >
          Compare
        </Link>{" "}
        ·{" "}
        <Link
          href="/watchlist"
          className="font-medium text-blue-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:text-blue-300 dark:focus-visible:outline-blue-300"
        >
          Watchlist
        </Link>
      </p>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Educational information, not investment advice.
      </p>
    </main>
  );
}
