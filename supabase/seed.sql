-- =============================================================================
-- Right Advisors — Fictional Stage B Development Seed (ZERO real personal data)
-- Safe to run on a local/staging Supabase project after 0001_init.sql.
-- =============================================================================

with agency as (
  insert into public.agencies (name, slug)
  values ('Right Advisors (Demo)', 'right-advisors-demo')
  on conflict (slug) do update set name = excluded.name
  returning id
),
rec_asha as (
  insert into public.recruiters (agency_id, full_name, email, role, initials)
  select id, 'Asha Nair', 'asha.nair@example.demo', 'lead', 'AN' from agency
  on conflict (email) do update set full_name = excluded.full_name
  returning id, agency_id
),
rec_rohan as (
  insert into public.recruiters (agency_id, full_name, email, role, initials)
  select id, 'Rohan Kulkarni', 'rohan.kulkarni@example.demo', 'recruiter', 'RK' from agency
  on conflict (email) do update set full_name = excluded.full_name
  returning id
),
cl_klinikum as (
  insert into public.clients (agency_id, name, country, sector, contact_name, contact_email)
  select agency_id, 'Klinikum Nord GmbH', 'Germany', 'Healthcare & Hospitality', 'Dr. Katrin Weber', 'katrin.weber@example.demo'
  from rec_asha
  returning id, agency_id
),
cl_helios as (
  insert into public.clients (agency_id, name, country, sector, contact_name, contact_email)
  select agency_id, 'HeliosTech Systems', 'India', 'Software & Data', 'Vikram Deshmukh', 'vikram.deshmukh@example.demo'
  from rec_asha
  returning id
),
cl_euro as (
  insert into public.clients (agency_id, name, country, sector, contact_name, contact_email)
  select agency_id, 'EuroTransit Logistics', 'Poland / Germany', 'Freight & Transport', 'Marek Nowak', 'marek.nowak@example.demo'
  from rec_asha
  returning id
)
insert into public.jobs (agency_id, client_id, assigned_recruiter_id, slug, title, category, location, openings, status, compensation, summary)
select cl_klinikum.agency_id, cl_klinikum.id, rec_asha.id, 'job-nursing-de', 'Registered Nurse (GNM) — Germany', 'Healthcare', 'Hamburg, Germany', 8, 'open', '€3,200–€3,800/mo', 'Full-time ICU and ward nursing positions with B2 German support.'
from cl_klinikum, rec_asha
union all
select cl_klinikum.agency_id, cl_helios.id, rec_rohan.id, 'job-java-dev', 'Senior Java Developer', 'Engineering', 'Bengaluru, India', 3, 'open', '₹24–₹32 LPA', 'Spring Boot microservices and distributed backend architecture.'
from cl_klinikum, cl_helios, rec_rohan
union all
select cl_klinikum.agency_id, cl_helios.id, rec_rohan.id, 'job-data-analyst', 'Data Analyst', 'Analytics', 'Pune, India', 2, 'open', '₹11–₹16 LPA', 'SQL, Python, BI dashboards, and cohort reporting.'
from cl_klinikum, cl_helios, rec_rohan
union all
select cl_klinikum.agency_id, cl_klinikum.id, rec_asha.id, 'job-ausbildung', 'Ausbildung — Hospitality', 'Vocational', 'Munich, Germany', 6, 'open', '€1,050–€1,250/mo', 'Dual vocational training program in hospitality operations.'
from cl_klinikum, rec_asha
union all
select cl_klinikum.agency_id, cl_euro.id, rec_asha.id, 'job-truck-driver', 'Heavy Truck Driver — Europe', 'Logistics', 'Wroclaw / Berlin', 5, 'open', '€2,400–€2,900/mo', 'Long-haul EU freight routes with Code 95 support.'
from cl_klinikum, cl_euro, rec_asha
on conflict (slug) do nothing;
