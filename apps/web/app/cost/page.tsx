import { CostChart } from "../../components/cost-chart";
import { graphQL } from "../../lib/api";

type SearchParams = {
  groupBy?: string;
};

type CostQuery = {
  costRollup: {
    points: Array<{
      date: string;
      groupValue: string;
      currency: string;
      actualCost: number;
      amortizedCost: number;
    }>;
  };
};

const COST_QUERY = `
query CostRollup($range: DateRangeInput!, $groupBy: String!) {
  costRollup(range: $range, groupBy: $groupBy) {
    points {
      date
      groupValue
      currency
      actualCost
      amortizedCost
    }
  }
}
`;

function dateString(daysAgo: number): string {
  const date = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

export default async function CostPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const groupBy = params.groupBy ?? "subscription";

  const data = await graphQL<CostQuery>(COST_QUERY, {
    range: {
      startDate: dateString(30),
      endDate: dateString(0),
    },
    groupBy,
  });

  const totals = data.costRollup.points.reduce(
    (acc, point) => {
      acc.actual += point.actualCost;
      acc.amortized += point.amortizedCost;
      return acc;
    },
    { actual: 0, amortized: 0 },
  );

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="grid three">
        <div className="card">
          <h3>Group By</h3>
          <p className="metric">{groupBy}</p>
        </div>
        <div className="card">
          <h3>Actual Total</h3>
          <p className="metric">${totals.actual.toFixed(2)}</p>
        </div>
        <div className="card">
          <h3>Amortized Total</h3>
          <p className="metric">${totals.amortized.toFixed(2)}</p>
        </div>
      </div>

      <div className="card">
        <h2>Cost Trend</h2>
        <CostChart data={data.costRollup.points} />
      </div>

      <div className="card">
        <h3>Top Groups</h3>
        <table>
          <thead>
            <tr>
              <th>Group</th>
              <th>Currency</th>
              <th>Actual</th>
              <th>Amortized</th>
            </tr>
          </thead>
          <tbody>
            {[...data.costRollup.points]
              .sort((a, b) => b.actualCost - a.actualCost)
              .slice(0, 20)
              .map((point, i) => (
                <tr key={`${point.groupValue}-${point.date}-${i}`}>
                  <td>{point.groupValue}</td>
                  <td>{point.currency}</td>
                  <td>${point.actualCost.toFixed(2)}</td>
                  <td>${point.amortizedCost.toFixed(2)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
