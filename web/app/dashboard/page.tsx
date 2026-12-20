import Disclaimer from "../Disclaimer";
import { ruleVersion } from "../sectors/bands";
import Dashboard from "./Dashboard";

export const metadata = { title: "Dashboard · InvestIQ" };
export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-8 px-4 pt-6 sm:px-6 lg:pt-10">
      <Dashboard
        ruleVersion={ruleVersion()}
        demo={process.env.NEXT_PUBLIC_DEMO_DATA === "1"}
      />
      <Disclaimer />
    </main>
  );
}
