--
-- PostgreSQL database dump
--

-- Dumped from database version 17.6
-- Dumped by pg_dump version 17.5

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: departments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.departments (
    department_id integer NOT NULL,
    department_name character varying(100) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.departments OWNER TO postgres;

--
-- Name: TABLE departments; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.departments IS 'Master list of all departments in the organization';


--
-- Name: departments_department_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.departments_department_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.departments_department_id_seq OWNER TO postgres;

--
-- Name: departments_department_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.departments_department_id_seq OWNED BY public.departments.department_id;


--
-- Name: employee_skills; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.employee_skills (
    employee_skill_id integer NOT NULL,
    emp_id integer NOT NULL,
    skill_id integer NOT NULL,
    proficiency_level character varying(20) NOT NULL,
    certified boolean DEFAULT false,
    certification_name character varying(200),
    certification_date date,
    expiry_date date,
    last_assessed date,
    CONSTRAINT employee_skills_proficiency_level_check CHECK (((proficiency_level)::text = ANY ((ARRAY['Beginner'::character varying, 'Intermediate'::character varying, 'Advanced'::character varying, 'Expert'::character varying])::text[])))
);


ALTER TABLE public.employee_skills OWNER TO postgres;

--
-- Name: TABLE employee_skills; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.employee_skills IS 'Junction table linking employees to their skills with proficiency levels';


--
-- Name: employee_skills_employee_skill_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.employee_skills_employee_skill_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.employee_skills_employee_skill_id_seq OWNER TO postgres;

--
-- Name: employee_skills_employee_skill_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.employee_skills_employee_skill_id_seq OWNED BY public.employee_skills.employee_skill_id;


--
-- Name: employees; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.employees (
    id integer NOT NULL,
    zoho_link_id character varying(100),
    employee_id character varying(50) NOT NULL,
    first_name character varying(100) NOT NULL,
    last_name character varying(100) NOT NULL,
    email character varying(120) NOT NULL,
    personal_email character varying(120),
    mobile_number character varying(20),
    date_of_birth date,
    father_name character varying(100),
    gender character varying(20),
    marital_status character varying(20),
    blood_group character varying(10),
    age integer,
    department character varying(100),
    designation character varying(100),
    zoho_role character varying(100),
    work_location_state character varying(50),
    employee_status character varying(50),
    employment_type character varying(50),
    onboarding_status character varying(50),
    date_of_joining date,
    date_of_exit date,
    current_experience numeric(6,0),
    total_experience numeric(6,0),
    expertise text,
    reporting_manager_name character varying(100),
    photo character varying(255),
    passport character varying(50),
    aadhaar character varying(20),
    pan character varying(20),
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    billing_rate_per_hour numeric(8,2),
    department_id integer,
    project_manager_id integer,
    CONSTRAINT chk_billing_rate_default CHECK ((billing_rate_per_hour >= (0)::numeric)),
    CONSTRAINT chk_billing_rate_positive CHECK (((billing_rate_per_hour IS NULL) OR (billing_rate_per_hour >= (0)::numeric))),
    CONSTRAINT chk_department_consistency CHECK ((((department IS NULL) AND (department_id IS NULL)) OR ((department IS NOT NULL) AND (department_id IS NOT NULL))))
);


ALTER TABLE public.employees OWNER TO postgres;

--
-- Name: COLUMN employees.billing_rate_per_hour; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.employees.billing_rate_per_hour IS 'Hourly billing rate for the employee';


--
-- Name: employees_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.employees_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.employees_id_seq OWNER TO postgres;

--
-- Name: employees_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.employees_id_seq OWNED BY public.employees.id;


--
-- Name: project_allocations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.project_allocations (
    id integer NOT NULL,
    employee_id integer NOT NULL,
    project_id integer NOT NULL,
    role character varying(100) NOT NULL,
    allocation_percentage integer NOT NULL,
    status character varying(50) NOT NULL,
    start_date date NOT NULL,
    end_date date,
    billable boolean,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    CONSTRAINT chk_allocation_dates CHECK (((end_date IS NULL) OR (end_date >= start_date))),
    CONSTRAINT chk_allocation_percentage CHECK (((allocation_percentage > 0) AND (allocation_percentage <= 100))),
    CONSTRAINT chk_allocation_status CHECK (((status)::text = ANY (ARRAY[('Planning'::character varying)::text, ('Active'::character varying)::text, ('Completed'::character varying)::text, ('On Hold'::character varying)::text])))
);


ALTER TABLE public.project_allocations OWNER TO postgres;

--
-- Name: project_allocations_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.project_allocations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.project_allocations_id_seq OWNER TO postgres;

--
-- Name: project_allocations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.project_allocations_id_seq OWNED BY public.project_allocations.id;


--
-- Name: project_budget_breakdown; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.project_budget_breakdown (
    breakdown_id integer NOT NULL,
    project_id integer NOT NULL,
    department_or_role character varying(100) NOT NULL,
    allocated_budget numeric(12,2) NOT NULL,
    spent_budget numeric(12,2) DEFAULT 0,
    percentage_of_total numeric(5,2) NOT NULL,
    CONSTRAINT chk_allocated_budget_positive CHECK ((allocated_budget >= (0)::numeric)),
    CONSTRAINT chk_percentage_valid CHECK (((percentage_of_total >= (0)::numeric) AND (percentage_of_total <= (100)::numeric))),
    CONSTRAINT chk_spent_budget_positive CHECK ((spent_budget >= (0)::numeric)),
    CONSTRAINT chk_spent_not_exceed_allocated CHECK ((spent_budget <= allocated_budget))
);


ALTER TABLE public.project_budget_breakdown OWNER TO postgres;

--
-- Name: TABLE project_budget_breakdown; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.project_budget_breakdown IS 'Track budget allocation by department/role for each project';


--
-- Name: project_budget_breakdown_breakdown_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.project_budget_breakdown_breakdown_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.project_budget_breakdown_breakdown_id_seq OWNER TO postgres;

--
-- Name: project_budget_breakdown_breakdown_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.project_budget_breakdown_breakdown_id_seq OWNED BY public.project_budget_breakdown.breakdown_id;


--
-- Name: projects; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.projects (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    status character varying(50) NOT NULL,
    start_date date NOT NULL,
    end_date date,
    estimated_team_size integer,
    progress_percentage integer,
    budget numeric(12,2),
    priority character varying(20),
    project_manager_id integer,
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    client character varying(100),
    spent_budget numeric(12,2),
    project_type character varying(50),
    CONSTRAINT chk_spent_budget_not_exceed_total CHECK (((spent_budget IS NULL) OR (budget IS NULL) OR (spent_budget <= budget)))
);


ALTER TABLE public.projects OWNER TO postgres;

--
-- Name: COLUMN projects.client; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.projects.client IS 'Client or customer name for the project';


--
-- Name: COLUMN projects.spent_budget; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.projects.spent_budget IS 'Amount of budget already spent on the project';


--
-- Name: COLUMN projects.project_type; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.projects.project_type IS 'Type of project: Customer Project, POC, DEMO, or CAPABILITY';


--
-- Name: projects_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.projects_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.projects_id_seq OWNER TO postgres;

--
-- Name: projects_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.projects_id_seq OWNED BY public.projects.id;


--
-- Name: skills; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.skills (
    skill_id integer NOT NULL,
    skill_name character varying(100) NOT NULL,
    skill_category character varying(50) NOT NULL,
    CONSTRAINT skills_skill_category_check CHECK (((skill_category)::text = ANY ((ARRAY['Hard Skill'::character varying, 'Soft Skill'::character varying])::text[])))
);


ALTER TABLE public.skills OWNER TO postgres;

--
-- Name: TABLE skills; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.skills IS 'Master list of all skills available in the organization';


--
-- Name: skills_skill_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.skills_skill_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.skills_skill_id_seq OWNER TO postgres;

--
-- Name: skills_skill_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.skills_skill_id_seq OWNED BY public.skills.skill_id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.users (
    id integer NOT NULL,
    email character varying(120) NOT NULL,
    password_hash character varying(255),
    name character varying(100) NOT NULL,
    role character varying(50) NOT NULL,
    google_id character varying(100),
    is_active boolean,
    created_at timestamp without time zone,
    updated_at timestamp without time zone
);


ALTER TABLE public.users OWNER TO postgres;

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO postgres;

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: departments department_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.departments ALTER COLUMN department_id SET DEFAULT nextval('public.departments_department_id_seq'::regclass);


--
-- Name: employee_skills employee_skill_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employee_skills ALTER COLUMN employee_skill_id SET DEFAULT nextval('public.employee_skills_employee_skill_id_seq'::regclass);


--
-- Name: employees id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employees ALTER COLUMN id SET DEFAULT nextval('public.employees_id_seq'::regclass);


--
-- Name: project_allocations id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_allocations ALTER COLUMN id SET DEFAULT nextval('public.project_allocations_id_seq'::regclass);


--
-- Name: project_budget_breakdown breakdown_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_budget_breakdown ALTER COLUMN breakdown_id SET DEFAULT nextval('public.project_budget_breakdown_breakdown_id_seq'::regclass);


--
-- Name: projects id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.projects ALTER COLUMN id SET DEFAULT nextval('public.projects_id_seq'::regclass);


--
-- Name: skills skill_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.skills ALTER COLUMN skill_id SET DEFAULT nextval('public.skills_skill_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: departments departments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.departments
    ADD CONSTRAINT departments_pkey PRIMARY KEY (department_id);


--
-- Name: employee_skills employee_skills_emp_id_skill_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employee_skills
    ADD CONSTRAINT employee_skills_emp_id_skill_id_key UNIQUE (emp_id, skill_id);


--
-- Name: employee_skills employee_skills_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employee_skills
    ADD CONSTRAINT employee_skills_pkey PRIMARY KEY (employee_skill_id);


--
-- Name: employees employees_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_pkey PRIMARY KEY (id);


--
-- Name: project_allocations project_allocations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_allocations
    ADD CONSTRAINT project_allocations_pkey PRIMARY KEY (id);


--
-- Name: project_budget_breakdown project_budget_breakdown_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_budget_breakdown
    ADD CONSTRAINT project_budget_breakdown_pkey PRIMARY KEY (breakdown_id);


--
-- Name: projects projects_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_pkey PRIMARY KEY (id);


--
-- Name: skills skills_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.skills
    ADD CONSTRAINT skills_pkey PRIMARY KEY (skill_id);


--
-- Name: project_allocations unique_employee_project_period; Type: CONSTRAINT; Schema: public; Owner: postgres
-- NOTE: This constraint allows the same project to be allocated to the same employee in different weeks
-- by including start_date and end_date in the unique constraint. This replaces the previous
-- unique_employee_project constraint that was too restrictive.
--

ALTER TABLE ONLY public.project_allocations
    ADD CONSTRAINT unique_employee_project_period UNIQUE (employee_id, project_id, start_date, end_date);


--
-- Name: users users_google_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_google_id_key UNIQUE (google_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: idx_departments_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_departments_name ON public.departments USING btree (department_name);


--
-- Name: idx_employee_skills_emp; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_employee_skills_emp ON public.employee_skills USING btree (emp_id);


--
-- Name: idx_employee_skills_skill; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_employee_skills_skill ON public.employee_skills USING btree (skill_id);


--
-- Name: idx_employees_billing_rate; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_employees_billing_rate ON public.employees USING btree (billing_rate_per_hour);


--
-- Name: idx_employees_department_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_employees_department_id ON public.employees USING btree (department_id);


--
-- Name: idx_project_budget_breakdown_project; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_project_budget_breakdown_project ON public.project_budget_breakdown USING btree (project_id);


--
-- Name: idx_projects_client; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_projects_client ON public.projects USING btree (client);


--
-- Name: idx_projects_project_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_projects_project_type ON public.projects USING btree (project_type);


--
-- Name: idx_skills_category; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_skills_category ON public.skills USING btree (skill_category);


--
-- Name: idx_skills_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_skills_name ON public.skills USING btree (skill_name);


--
-- Name: ix_employees_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_employees_email ON public.employees USING btree (email);


--
-- Name: ix_employees_employee_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_employees_employee_id ON public.employees USING btree (employee_id);


--
-- Name: ix_employees_zoho_link_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_employees_zoho_link_id ON public.employees USING btree (zoho_link_id);


--
-- Name: ix_users_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_users_email ON public.users USING btree (email);


--
-- Name: idx_project_allocations_employee_project_dates; Type: INDEX; Schema: public; Owner: postgres
-- NOTE: Performance index for the unique constraint to improve query performance
-- when searching for allocations by employee, project, and date ranges.
--

CREATE INDEX idx_project_allocations_employee_project_dates ON public.project_allocations USING btree (employee_id, project_id, start_date, end_date);


--
-- Name: employee_skills employee_skills_emp_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employee_skills
    ADD CONSTRAINT employee_skills_emp_id_fkey FOREIGN KEY (emp_id) REFERENCES public.employees(id) ON DELETE CASCADE;


--
-- Name: employee_skills employee_skills_skill_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employee_skills
    ADD CONSTRAINT employee_skills_skill_id_fkey FOREIGN KEY (skill_id) REFERENCES public.skills(skill_id) ON DELETE CASCADE;


--
-- Name: employees employees_project_manager_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_project_manager_id_fkey FOREIGN KEY (project_manager_id) REFERENCES public.employees(id);


--
-- Name: employees employees_reporting_manager_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
-- NOTE: This constraint was removed because reporting_manager_id was changed to reporting_manager_name (string)
--

-- ALTER TABLE ONLY public.employees
--     ADD CONSTRAINT employees_reporting_manager_id_fkey FOREIGN KEY (reporting_manager_id) REFERENCES public.employees(id);


--
-- Name: employees fk_employees_department; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT fk_employees_department FOREIGN KEY (department_id) REFERENCES public.departments(department_id);


--
-- Name: project_allocations project_allocations_employee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_allocations
    ADD CONSTRAINT project_allocations_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.employees(id);


--
-- Name: project_allocations project_allocations_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_allocations
    ADD CONSTRAINT project_allocations_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id);


--
-- Name: project_budget_breakdown project_budget_breakdown_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_budget_breakdown
    ADD CONSTRAINT project_budget_breakdown_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: projects projects_project_manager_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_project_manager_id_fkey FOREIGN KEY (project_manager_id) REFERENCES public.employees(id);


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: pg_database_owner
--

GRANT ALL ON SCHEMA public TO cloudsqlsuperuser;


--
-- PostgreSQL database dump complete
--
