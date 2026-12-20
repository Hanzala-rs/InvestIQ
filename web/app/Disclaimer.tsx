import Link from "next/link";
import { LINK } from "./sectors/bands";

export default function Disclaimer() {
  return (
    <p className="text-sm text-neutral-600 dark:text-neutral-400">
      <span>Educational information, not investment advice.</span>{" "}
      <Link href="/methodology" className={LINK}>
        How the scores work
      </Link>
    </p>
  );
}
