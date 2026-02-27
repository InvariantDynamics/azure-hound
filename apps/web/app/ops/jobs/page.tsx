import { graphQL } from "../../../lib/api";

type JobsQuery = {
  jobRuns: {
    items: Array<{
      id: string;
      type: string;
      status: string;
      subscriptionId?: string;
      scheduledAt: string;
      startedAt?: string;
      completedAt?: string;
      errorMessage?: string;
    }>;
  };
};

const JOBS_QUERY = `
query Jobs($limit: Int) {
  jobRuns(limit: $limit) {
    items {
      id
      type
      status
      subscriptionId
      scheduledAt
      startedAt
      completedAt
      errorMessage
    }
  }
}
`;

export default async function JobsPage() {
  const data = await graphQL<JobsQuery>(JOBS_QUERY, {
    limit: 200,
  });

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="card">
        <h2>Operational Jobs</h2>
        <p>Discovery and cost pipeline runs with status, timing, and errors.</p>
      </div>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Type</th>
              <th>Status</th>
              <th>Subscription</th>
              <th>Scheduled</th>
              <th>Started</th>
              <th>Completed</th>
              <th>Error</th>
            </tr>
          </thead>
          <tbody>
            {data.jobRuns.items.map((job) => (
              <tr key={job.id}>
                <td className="kv">{job.id}</td>
                <td>{job.type}</td>
                <td>
                  <span className="tag">{job.status}</span>
                </td>
                <td>{job.subscriptionId ?? "-"}</td>
                <td>{job.scheduledAt?.slice(0, 19).replace("T", " ")}</td>
                <td>{job.startedAt?.slice(0, 19).replace("T", " ") ?? "-"}</td>
                <td>{job.completedAt?.slice(0, 19).replace("T", " ") ?? "-"}</td>
                <td>{job.errorMessage ?? "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
