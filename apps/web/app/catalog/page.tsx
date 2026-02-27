import Link from "next/link";
import { graphQL } from "../../lib/api";

type SearchParams = {
  subscriptionId?: string;
  location?: string;
  type?: string;
  tagKey?: string;
  search?: string;
};

type CatalogQuery = {
  resources: {
    page: number;
    pageSize: number;
    items: Array<{
      id: string;
      name: string;
      type: string;
      location: string;
      subscriptionId: string;
      resourceGroup?: string;
      tags: Array<{ key: string; value: string }>;
      lastSeenAt: string;
    }>;
  };
};

const QUERY = `
query Catalog($filter: ResourceFilter, $page: Int, $pageSize: Int) {
  resources(filter: $filter, page: $page, pageSize: $pageSize) {
    page
    pageSize
    items {
      id
      name
      type
      location
      subscriptionId
      resourceGroup
      tags { key value }
      lastSeenAt
    }
  }
}
`;

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const filter = {
    subscriptionId: params.subscriptionId,
    location: params.location,
    resourceType: params.type,
    tagKey: params.tagKey,
    search: params.search,
  };

  const data = await graphQL<CatalogQuery>(QUERY, {
    filter,
    page: 1,
    pageSize: 100,
  });

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="card">
        <h2>Catalog Explorer</h2>
        <p>
          Control-plane and selected data-plane entities discovered across subscriptions. Filters are URL-driven,
          so links can be shared between teams.
        </p>
        <div>
          {Object.entries(filter)
            .filter(([, value]) => Boolean(value))
            .map(([key, value]) => (
              <span key={key} className="tag">
                {key}:{value}
              </span>
            ))}
        </div>
      </div>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Location</th>
              <th>Subscription</th>
              <th>Tags</th>
              <th>Last Seen</th>
            </tr>
          </thead>
          <tbody>
            {data.resources.items.map((resource) => (
              <tr key={resource.id}>
                <td>
                  <Link href={`/resource/${encodeURIComponent(resource.id)}`}>{resource.name}</Link>
                  <div className="kv">{resource.resourceGroup ?? "-"}</div>
                </td>
                <td>{resource.type}</td>
                <td>{resource.location}</td>
                <td>{resource.subscriptionId}</td>
                <td>
                  {resource.tags.slice(0, 3).map((tag) => (
                    <span className="tag" key={`${resource.id}-${tag.key}`}>
                      {tag.key}:{tag.value}
                    </span>
                  ))}
                </td>
                <td>{resource.lastSeenAt?.slice(0, 19).replace("T", " ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
