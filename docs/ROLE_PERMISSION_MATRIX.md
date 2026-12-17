# Identity foundation permission matrix

Current migration, pending actual Supabase QA. Access not explicitly granted is denied.

| Principal | Own profile | Other profiles | Own role list | Role changes | Active public catalogue | Alter prices |
|---|---|---|---|---|---|---|
| anon | denied | denied | denied | denied | read | denied |
| authenticated with active profile | read; update display_name only | denied | read | denied | read | denied |
| suspended or disabled | read own status | denied | denied | denied | read | denied |

All role names (SUPER_ADMIN, ADMIN, INSTRUCTOR, STUDENT, GUARDIAN) are allowed values in the protected table, not yet enabled business privileges. Only trusted database operators may change roles or prices until audited, server-authorised flows are implemented. No child links, staff permissions, payments or other role-specific grants exist yet.
