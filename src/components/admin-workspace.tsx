import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { formatPrice } from '@/lib/programmes';
import {
  parsePage,
  type AdminSection,
} from '@/lib/admin/policy';
import {
  knownRoles,
  roleLabels,
} from '@/lib/auth/policy';
import { updateCataloguePrice } from '@/app/dashboard/actions';
import { SubmitButton } from '@/components/submit-button';

const notices: Record<string, string> = {
  saved: 'Price updated and audited.',
  invalid: 'Enter a valid MYR amount with up to two decimal places.',
  unchanged: 'No price change was submitted.',
  stale: 'The price has changed or the plan is unavailable. Review the current amount before retrying.',
  failed: 'Price update failed. Please try again.',
};

const pageSize = 25;

const localDate = new Intl.DateTimeFormat('en-MY', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kuala_Lumpur',
});

function Pagination({
  route,
  section,
  page,
  more,
}: {
  route: string;
  section: string;
  page: number;
  more: boolean;
}) {
  const base =
    '/dashboard/' + route + '?section=' + section + '&page=';

  return (
    <nav className="admin-pagination" aria-label="Pagination">
      {page > 1 && (
        <Link className="btn secondary" href={base + (page - 1)}>
          Previous
        </Link>
      )}

      <span>Page {page}</span>

      {more && page < 10000 && (
        <Link className="btn secondary" href={base + (page + 1)}>
          Next
        </Link>
      )}
    </nav>
  );
}

function Unavailable() {
  return (
    <div className="portal-card" role="alert">
      <h2>Data unavailable</h2>
      <p>
        Could not load this workspace. Refresh to try again,
        or contact your administrator.
      </p>
    </div>
  );
}

export async function AdminWorkspace({
  route,
  section,
  pageValue,
  notice,
}: {
  route: string;
  section: Exclude<AdminSection, 'overview'>;
  pageValue: unknown;
  notice: unknown;
}) {
  const client = await createClient();
  const page = parsePage(pageValue);
  const from = (page - 1) * pageSize;

  if (section === 'pricing') {
    const [plans, programmes] = await Promise.all([
      client
        .from('membership_plans')
        .select('id,programme_slug,kind,price_sen,active')
        .order('programme_slug')
        .order('kind'),

      client
        .from('programmes')
        .select('slug,name,active'),
    ]);

    if (plans.error || programmes.error) {
      return <Unavailable />;
    }

    const names = new Map(
      programmes.data.map((p) => [p.slug, p])
    );

    return (
      <>
        <h1>Programme pricing</h1>

        <p className="lead">
          Manage monthly membership and trial prices in MYR.
          Only catalogue prices are edited.
        </p>

        {typeof notice === 'string' &&
          Object.hasOwn(notices, notice) && (
            <p className="auth-notice" role="status">
              {notices[notice]}
            </p>
          )}

        {plans.data.length === 0 && (
          <div className="portal-card">
            <p>No plans configured.</p>
          </div>
        )}

        <div className="admin-price-grid">
          {plans.data.map((plan) => {
            const programme = names.get(plan.programme_slug);

            return (
              <section className="portal-card" key={plan.id}>
                <p className="eyebrow">
                  {plan.kind === 'MONTHLY'
                    ? 'Monthly membership'
                    : 'Trial access'}
                </p>

                <h2>
                  {programme?.name ?? plan.programme_slug}
                </h2>

                <p className="admin-current-price">
                  {formatPrice(plan.price_sen)}
                </p>

                <p>
                  {plan.active && programme?.active
                    ? 'Published'
                    : 'Not published'}
                </p>

                <form
                  className="admin-price-form"
                  action={updateCataloguePrice}
                >
                  <input
                    type="hidden"
                    name="route"
                    value={route}
                  />

                  <input
                    type="hidden"
                    name="id"
                    value={plan.id}
                  />

                  <input
                    type="hidden"
                    name="previous"
                    value={(plan.price_sen / 100).toFixed(2)}
                  />

                  <label className="auth-field">
                    Price (RM)

                    <input
                      name="price"
                      inputMode="decimal"
                      required
                      maxLength={11}
                      defaultValue={
                        (plan.price_sen / 100).toFixed(2)
                      }
                    />
                  </label>

                  <SubmitButton>Save price</SubmitButton>
                </form>
              </section>
            );
          })}
        </div>
      </>
    );
  }

  if (section === 'accounts') {
    const profiles = await client
      .from('profiles')
      .select('id,display_name,account_status,created_at')
      .order('id')
      .range(from, from + pageSize);

    if (profiles.error) {
      return <Unavailable />;
    }

    const rows = profiles.data.slice(0, pageSize);

    const roles = rows.length
      ? await client
          .from('user_roles')
          .select('user_id,role')
          .in('user_id', rows.map((p) => p.id))
      : { data: [], error: null };

    if (roles.error) {
      return <Unavailable />;
    }

    return (
      <>
        <h1>Accounts</h1>

        <p className="lead">
          View account status and assigned roles.
          Role changes and linked-child management are not
          available in this increment.
        </p>

        <div className="portal-card admin-table-wrap">
          {rows.length === 0 ? (
            <p>No accounts on this page.</p>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Account</th>
                  <th scope="col">Status</th>
                  <th scope="col">Roles</th>
                  <th scope="col">Created (MYT)</th>
                </tr>
              </thead>

              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>
                        {p.display_name || 'Unnamed account'}
                      </strong>
                      <small>{p.id.slice(0, 8)}</small>
                    </td>

                    <td>{p.account_status}</td>

                    <td>
                      {knownRoles(
                        (roles.data ?? [])
                          .filter((r) => r.user_id === p.id)
                          .map((r) => r.role)
                      )
                        .map((r) => roleLabels[r])
                        .join(', ') || 'None'}
                    </td>

                    <td>
                      {localDate.format(new Date(p.created_at))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <Pagination
            route={route}
            section={section}
            page={page}
            more={profiles.data.length > pageSize}
          />
        </div>
      </>
    );
  }

  const audit = await client
    .from('catalogue_price_audit')
    .select(
      'id,actor_id,plan_id,old_price_sen,new_price_sen,changed_at'
    )
    .order('changed_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, from + pageSize);

  if (audit.error) {
    return <Unavailable />;
  }

  const rows = audit.data.slice(0, pageSize);

  return (
    <>
      <h1>Price audit</h1>

      <p className="lead">
        Database-recorded history of price changes.
        Records cannot be edited through the dashboard.
      </p>

      <div className="portal-card admin-table-wrap">
        {rows.length === 0 ? (
          <p>No price changes recorded.</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Changed (MYT)</th>
                <th scope="col">Plan ID</th>
                <th scope="col">Actor ID</th>
                <th scope="col">Previous</th>
                <th scope="col">New</th>
              </tr>
            </thead>

            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    {localDate.format(new Date(row.changed_at))}
                  </td>
                  <td>{row.plan_id}</td>
                  <td>{row.actor_id}</td>
                  <td>{formatPrice(row.old_price_sen)}</td>
                  <td>{formatPrice(row.new_price_sen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <Pagination
          route={route}
          section={section}
          page={page}
          more={audit.data.length > pageSize}
        />
      </div>
    </>
  );
}
