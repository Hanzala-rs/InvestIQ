import Assistant from "../assistant/Assistant";
import Disclaimer from "../Disclaimer";
import { ruleVersion } from "../sectors/bands";
import Dashboard from "./Dashboard";

export const metadata = { title: "Dashboard · InvestIQ" };
export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 pt-6 sm:px-6 lg:pt-10">
      <div className="flex items-start gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-8">
          <Dashboard
            ruleVersion={ruleVersion()}
            demo={process.env.NEXT_PUBLIC_DEMO_DATA === "1"}
          />
          <Disclaimer />
        </div>
        <Assistant dashboard />
      </div>
    </main>
  );
}
