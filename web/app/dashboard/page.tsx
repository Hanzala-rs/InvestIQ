import Assistant from "../assistant/Assistant";
import Disclaimer from "../Disclaimer";
import { ruleVersion } from "../sectors/bands";
import Dashboard from "./Dashboard";

export const metadata = { title: "Dashboard · InvestIQ" };
export default function DashboardPage() {
  return (
    <main className="workspace">
      <div className="desk">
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
