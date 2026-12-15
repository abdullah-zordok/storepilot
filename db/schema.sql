-- Run once as migration owner. Set the application role password separately.
begin;
create role labs_storepilot_app login noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
create schema labs_storepilot;
revoke all on schema labs_storepilot from public;
grant usage on schema labs_storepilot to labs_storepilot_app;
create table labs_storepilot.workspaces (
 workspace text primary key check(length(workspace)=64),
 version uuid not null,
 state jsonb not null,
 saved_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 days'
);
create index on labs_storepilot.workspaces(expires_at);

alter table labs_storepilot.workspaces enable row level security;
create policy isolate_workspace on labs_storepilot.workspaces for all to labs_storepilot_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_storepilot.workspaces to labs_storepilot_app;
create table labs_storepilot.rate_limits (
 bucket text primary key, hits integer not null default 1, created_at timestamptz not null default now()
);
alter table labs_storepilot.rate_limits enable row level security;
create policy throttle on labs_storepilot.rate_limits for all to labs_storepilot_app using(true) with check(true);
grant select,insert,update on labs_storepilot.rate_limits to labs_storepilot_app;

create table labs_storepilot.products (
 workspace text not null references labs_storepilot.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_storepilot.products enable row level security;
create policy isolate_workspace on labs_storepilot.products for all to labs_storepilot_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_storepilot.products to labs_storepilot_app;

create table labs_storepilot.demo_orders (
 workspace text not null references labs_storepilot.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_storepilot.demo_orders enable row level security;
create policy isolate_workspace on labs_storepilot.demo_orders for all to labs_storepilot_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_storepilot.demo_orders to labs_storepilot_app;

create table labs_storepilot.order_items (
 workspace text not null references labs_storepilot.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_storepilot.order_items enable row level security;
create policy isolate_workspace on labs_storepilot.order_items for all to labs_storepilot_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_storepilot.order_items to labs_storepilot_app;

create table labs_storepilot.inventory (
 workspace text not null references labs_storepilot.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_storepilot.inventory enable row level security;
create policy isolate_workspace on labs_storepilot.inventory for all to labs_storepilot_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_storepilot.inventory to labs_storepilot_app;

create table labs_storepilot.reports (
 workspace text not null references labs_storepilot.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_storepilot.reports enable row level security;
create policy isolate_workspace on labs_storepilot.reports for all to labs_storepilot_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_storepilot.reports to labs_storepilot_app;

create table labs_storepilot.saved_filters (
 workspace text not null references labs_storepilot.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_storepilot.saved_filters enable row level security;
create policy isolate_workspace on labs_storepilot.saved_filters for all to labs_storepilot_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_storepilot.saved_filters to labs_storepilot_app;

create table labs_storepilot.restock_plans (
 workspace text not null references labs_storepilot.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_storepilot.restock_plans enable row level security;
create policy isolate_workspace on labs_storepilot.restock_plans for all to labs_storepilot_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_storepilot.restock_plans to labs_storepilot_app;
commit;
