import { redirect } from "next/navigation";

// The dashboard is the app's front page; the old link list lives in its header.
export default function Home() {
  redirect("/dashboard");
}
