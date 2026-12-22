import Link from "next/link";
import { graphQL, isBackendUnavailable } from "../../lib/api";
import { ExportButton } from "../../components/export-button";
import { getDemoCatalogData } from "../../lib/demo-mode";
import { buildPathWithQuery } from "../../lib/url";

type SearchParams = {
  subscriptionId?: string;
  resourceGroup?: string;
  location?: string;
  type?: string;
  tagKey?: string;
  search?: string;
  page?: string;
  groupPage?: string;
};

type CatalogQuery = {
  resourceGroups: {
    page: number;
    pageSize: number;
    totalCount: number;
    items: Array<{
      subscriptionId: string;
      resourceGroup: string;
      location?: string | null;
      resourceCount: number;
    }>;
  };
  resources: {
    page: number;
    pageSize: number;
    totalCount: number;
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
query Catalog(
  $groupFilter: ResourceFilter
  $groupPage: Int
  $groupPageSize: Int
  $resourceFilter: ResourceFilter
  $resourcePage: Int
  $resourcePageSize: Int
) {
  resourceGroups(filter: $groupFilter, page: $groupPage, pageSize: $groupPageSize) {
    page pageSize totalCount
    items { subscriptionId resourceGroup location resourceCount }
  }
  resources(filter: $resourceFilter, page: $resourcePage, pageSize: $resourcePageSize) {
    page pageSize totalCount
    items { id name type location subscriptionId resourceGroup tags { key value } lastSeenAt }
  }
}
`;

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const resourcePage = Math.max(Number(params.page ?? "1"), 1);
  const groupPage = Math.max(Number(params.groupPage ?? "1"), 1);
  const selectedResourceGroup = params.resourceGroup?.toLowerCase();

  const sharedFilter = {
    subscriptionId: params.subscriptionId,
    location: params.location,
    resourceType: params.type,
    tagKey: params.tagKey,
    search: params.search,
  };

  let data: CatalogQuery;
  let isDemo = false;
  try {
    data = await graphQL<CatalogQuery>(QUERY, {
      groupFilter: sharedFilter,
      groupPage,
      groupPageSize: 25,
      resourceFilter: { ...sharedFilter, resourceGroup: selectedResourceGroup },
      resourcePage,
      resourcePageSize: selectedResourceGroup ? 100 : 25,
    });
  } catch (error) {
    if (!isBackendUnavailable(error)) throw error;
    data = getDemoCatalogData(params);
    isDemo = true;
  }

  const exportParams = {
    subscriptionId: params.subscriptionId,
    resourceGroup: params.resourceGroup,
    location: params.location,
    type: params.type,
    tagKey: params.tagKey,
    search: params.search,
  };
  const exportCsvHref = buildPathWithQuery("/api/reports/inventory", {
    ...exportParams,
    format: "csv",
  });
  const exportMdHref = buildPathWithQuery("/api/reports/inventory", {
    ...exportParams,
    format: "md",
  });

  const activeFilters = Object.entries({
    subscriptionId: params.subscriptionId,
    location: params.location,
    type: params.type,
    tagKey: params.tagKey,
    search: params.search,
    resourceGroup: selectedResourceGroup,
  }).filter(([, v]) => Boolean(v));

  return (
    <div className="grid" style={{ gap: 18 }}>
      {isDemo && (
        <div className="alert alert-warning">
          <strong>Demo Mode</strong> — API backend not connected. Showing representative sample data so you can preview the UI. Connect the backend to see your live inventory.
        </div>
      )}
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Resource Inventory</h1>
          <p className="page-subtitle">
            {data.resourceGroups.totalCount} resource groups · {data.resources.totalCount} total resources
          </p>
        </div>
        <div className="btn-group">
          <ExportButton href={exportCsvHref} label="Export CSV" />
          <ExportButton href={exportMdHref} label="Export MD" />
        </div>
      </div>

      {activeFilters.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span className="kv">Active filters:</span>
          {activeFilters.map(([key, value]) => (
            <span key={key} className="tag">{key}:{value}</span>
          ))}
          <Link href="/catalog" className="btn btn-ghost btn-sm">Clear all</Link>
        </div>
      )}

      <div className="card">
        <h3>Resource Groups</h3>
        <p style={{ marginBottom: 12 }}>
          Select a resource group to inspect its resources. Inventory is scoped per-group to keep responses fast.
          {selectedResourceGroup && (
            <>
              {" "}
              <Link href={buildHref(params, { resourceGroup: undefined, page: "1" })}>
                Clear group focus
              </Link>
            </>
          )}
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Resource Group</th>
                <th>Subscription</th>
                <th>Location</th>
                <th style={{ textAlign: "right" }}>Resources</th>
              </tr>
            </thead>
            <tbody>
              {data.resourceGroups.items.map((group) => (
                <tr key={`${group.subscriptionId}:${group.resourceGroup}`}>
                  <td>
                    <Link href={buildHref(params, { resourceGroup: group.resourceGroup, page: "1" })}>
                      {group.resourceGroup}
                    </Link>
                    {selectedResourceGroup === group.resourceGroup.toLowerCase() && (
                      <span className="tag" style={{ marginLeft: 6 }}>selected</span>
                    )}
                  </td>
                  <td className="kv">{group.subscriptionId}</td>
                  <td>{group.location ?? "—"}</td>
                  <td style={{ textAlign: "right" }}>
                    <span className="kv">{group.resourceCount}</span>
                  </td>
                </tr>
              ))}
              {data.resourceGroups.items.length === 0 && (
                <tr>
                  <td colSpan={4} className="empty-state">No resource groups found</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          currentPage={groupPage}
          totalCount={data.resourceGroups.totalCount}
          pageSize={data.resourceGroups.pageSize}
          hrefBuilder={(p) => buildHref(params, { groupPage: String(p) })}
        />
      </div>

      <div className="card">
        <h3>
          {selectedResourceGroup ? `Resources in ${selectedResourceGroup}` : "Resource Preview"}
        </h3>
        <p style={{ marginBottom: 12 }}>
          {selectedResourceGroup
            ? `${data.resources.items.length} of ${data.resources.totalCount} resources in the selected group.`
            : "Select a resource group above to explore its full resource list. The preview below is paginated."}
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Location</th>
                <th>Resource Group</th>
                <th>Tags</th>
                <th>Last Seen</th>
              </tr>
            </thead>
            <tbody>
              {data.resources.items.map((resource) => (
                <tr key={resource.id}>
                  <td>
                    <Link href={`/resource/${encodeURIComponent(resource.id)}`}>
                      {resource.name}
                    </Link>
                  </td>
                  <td className="kv" style={{ fontSize: 12 }}>{resource.type.split("/").pop()}</td>
                  <td>{resource.location}</td>
                  <td>{resource.resourceGroup ?? "ungrouped"}</td>
                  <td>
                    {resource.tags.length === 0
                      ? <span className="kv">—</span>
                      : resource.tags.slice(0, 3).map((tag) => (
                          <span className="tag" key={`${resource.id}-${tag.key}`}>
                            {tag.key}:{tag.value}
                          </span>
                        ))}
                    {resource.tags.length > 3 && (
                      <span className="kv"> +{resource.tags.length - 3}</span>
                    )}
                  </td>
                  <td className="kv">{resource.lastSeenAt?.slice(0, 19).replace("T", " ")}</td>
                </tr>
              ))}
              {data.resources.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-state">No resources found</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {selectedResourceGroup && (
          <Pagination
            currentPage={resourcePage}
            totalCount={data.resources.totalCount}
            pageSize={data.resources.pageSize}
            hrefBuilder={(p) => buildHref(params, { page: String(p) })}
          />
        )}
      </div>
    </div>
  );
}

function buildHref(params: SearchParams, overrides: Record<string, string | undefined>): string {
  return buildPathWithQuery("/catalog", {
    subscriptionId: params.subscriptionId,
    resourceGroup: params.resourceGroup,
    location: params.location,
    type: params.type,
    tagKey: params.tagKey,
    search: params.search,
    page: params.page,
    groupPage: params.groupPage,
    ...overrides,
  });
}

function Pagination({
  currentPage,
  totalCount,
  pageSize,
  hrefBuilder,
}: {
  currentPage: number;
  totalCount: number;
  pageSize: number;
  hrefBuilder: (page: number) => string;
}) {
  const totalPages = Math.max(Math.ceil(totalCount / pageSize), 1);
  if (totalPages <= 1) return null;

  return (
    <div className="pagination">
      <Link
        href={hrefBuilder(Math.max(currentPage - 1, 1))}
        className={`btn btn-ghost btn-sm ${currentPage <= 1 ? "disabled" : ""}`}
        aria-disabled={currentPage <= 1}
      >
        ← Previous
      </Link>
      <span className="kv">Page {currentPage} of {totalPages}</span>
      <Link
        href={hrefBuilder(Math.min(currentPage + 1, totalPages))}
        className={`btn btn-ghost btn-sm ${currentPage >= totalPages ? "disabled" : ""}`}
        aria-disabled={currentPage >= totalPages}
      >
        Next →
      </Link>
    </div>
  );
}
