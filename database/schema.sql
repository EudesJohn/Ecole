-- Schéma de référence Supabase. Sauvegarder et valider en préproduction avant application.
-- Une anomalie de données provoque un rollback ; aucune correction destructive implicite.
BEGIN;

CREATE TABLE IF NOT EXISTS public.schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nom text NOT NULL,
  abreviation text NOT NULL UNIQUE, ville text NOT NULL DEFAULT '', pays text NOT NULL DEFAULT 'Bénin',
  logo_url text, admin_email text, status text NOT NULL DEFAULT 'active',
  restricted_until timestamptz, restricted_at timestamptz, restriction_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS restricted_until timestamptz;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS restricted_at timestamptz;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS restriction_reason text;
ALTER TABLE public.schools DROP CONSTRAINT IF EXISTS schools_status_check;
ALTER TABLE public.schools ADD CONSTRAINT schools_status_check CHECK (status IN ('active','restricted','suspended','pending'));

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'parent' CHECK (role IN ('parent','teacher','admin','super_admin')),
  school_id uuid REFERENCES public.schools(id), email text, prenom text, nom text,
  full_name text GENERATED ALWAYS AS (prenom || ' ' || nom) STORED,
  matiere jsonb NOT NULL DEFAULT '[]', classe_assignee jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);

CREATE TABLE IF NOT EXISTS public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id),
  nom text NOT NULL, niveau text, cycle text NOT NULL DEFAULT 'secondaire',
  effectif integer DEFAULT 35, promotion_order integer, compo_count integer DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS compo_count integer DEFAULT 1;
ALTER TABLE public.classes DROP CONSTRAINT IF EXISTS classes_nom_key;
CREATE UNIQUE INDEX IF NOT EXISTS classes_name_school_key ON public.classes(nom, school_id);
CREATE UNIQUE INDEX IF NOT EXISTS classes_id_school_key ON public.classes(id, school_id);

CREATE TABLE IF NOT EXISTS public.matieres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id),
  classe_id uuid NOT NULL REFERENCES public.classes(id), nom text NOT NULL,
  coefficient integer NOT NULL DEFAULT 1 CHECK (coefficient > 0), category text NOT NULL DEFAULT 'ECRITE',
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(nom, classe_id)
);
ALTER TABLE public.matieres ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
CREATE UNIQUE INDEX IF NOT EXISTS matieres_id_school_key ON public.matieres(id, school_id);

CREATE TABLE IF NOT EXISTS public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id),
  matricule text NOT NULL UNIQUE, prenom text NOT NULL, nom text NOT NULL,
  classe_id uuid REFERENCES public.classes(id), date_naissance date,
  sexe text CHECK (sexe IN ('M','F')), telephone_parent text,
  parent_id uuid REFERENCES public.profiles(id), verify_token text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS telephone_parent text;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS verify_token text;
-- UUID v4 tokens provide a nonsequential public reference without a pgcrypto dependency.
UPDATE public.students SET verify_token = replace(gen_random_uuid()::text, '-', '') WHERE verify_token IS NULL;
ALTER TABLE public.students ALTER COLUMN verify_token SET DEFAULT replace(gen_random_uuid()::text, '-', '');
ALTER TABLE public.students ALTER COLUMN verify_token SET NOT NULL;
ALTER TABLE public.students ALTER COLUMN matricule DROP DEFAULT;
DROP TRIGGER IF EXISTS students_set_verify_token ON public.students;
CREATE UNIQUE INDEX IF NOT EXISTS students_verify_token_key ON public.students(verify_token);
CREATE UNIQUE INDEX IF NOT EXISTS students_id_school_key ON public.students(id, school_id);

CREATE TABLE IF NOT EXISTS public.grades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  matiere_id uuid NOT NULL REFERENCES public.matieres(id) ON DELETE CASCADE,
  interro1 numeric, interro2 numeric, interro3 numeric, dw numeric, d1 numeric, d2 numeric,
  note_cm numeric, note_cp numeric, composition numeric, note_orale numeric, note_pratique numeric,
  compositions jsonb DEFAULT '[]', trimestre integer NOT NULL DEFAULT 1,
  school_year text NOT NULL, evaluation_type text NOT NULL DEFAULT 'composition', period_label text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.grades ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.grades ADD COLUMN IF NOT EXISTS compositions jsonb DEFAULT '[]';
ALTER TABLE public.grades ADD COLUMN IF NOT EXISTS period_label text;
UPDATE public.grades SET period_label = 'Trimestre ' || trimestre WHERE period_label IS NULL;
ALTER TABLE public.grades ALTER COLUMN period_label SET NOT NULL;
ALTER TABLE public.grades DROP CONSTRAINT IF EXISTS unique_grade_entry;
ALTER TABLE public.grades DROP CONSTRAINT IF EXISTS grades_student_id_matiere_id_trimestre_school_year_evaluati_key;
ALTER TABLE public.grades ADD CONSTRAINT unique_grade_entry UNIQUE(student_id,matiere_id,trimestre,school_year,evaluation_type,period_label);

CREATE TABLE IF NOT EXISTS public.absences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  classe_id uuid NOT NULL REFERENCES public.classes(id), matiere_id uuid NOT NULL REFERENCES public.matieres(id),
  date date NOT NULL DEFAULT current_date, status text NOT NULL DEFAULT 'present', commentaire text,
  school_year text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(student_id,date,matiere_id,school_year)
);
ALTER TABLE public.absences ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.absences ADD COLUMN IF NOT EXISTS commentaire text;
ALTER TABLE public.absences DROP CONSTRAINT IF EXISTS absences_status_check;
ALTER TABLE public.absences ADD CONSTRAINT absences_status_check CHECK (status IN ('present','absent','retard'));

CREATE TABLE IF NOT EXISTS public.cahier_texte (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id),
  teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  classe_id uuid NOT NULL REFERENCES public.classes(id), matiere_id uuid NOT NULL REFERENCES public.matieres(id),
  date date NOT NULL DEFAULT current_date, heure text, chapitre text NOT NULL, resume text,
  school_year text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.cahier_texte ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);

CREATE TABLE IF NOT EXISTS public.school_config (
  school_id uuid NOT NULL REFERENCES public.schools(id), key text NOT NULL, value text NOT NULL,
  PRIMARY KEY(school_id,key)
);
ALTER TABLE public.school_config ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
DO $$ DECLARE item record; BEGIN
  FOR item IN SELECT conname FROM pg_constraint WHERE conrelid='public.school_config'::regclass AND contype='p' LOOP
    EXECUTE format('ALTER TABLE public.school_config DROP CONSTRAINT %I', item.conname);
  END LOOP;
END $$;
ALTER TABLE public.school_config ADD PRIMARY KEY(school_id,key);
-- Restore defaults for establishments whose configuration was lost during tenant migration.
INSERT INTO public.school_config(school_id,key,value)
SELECT s.id,d.key,d.value FROM public.schools s
CROSS JOIN (VALUES
  ('current_trimestre','1'),
  ('current_year',to_char(current_date,'YYYY')||'-'||(extract(year from current_date)::integer+1)::text),
  ('primaire_compo_count','3'),
  ('maternelle_compo_count','3')
) AS d(key,value)
ON CONFLICT (school_id,key) DO NOTHING;

-- Refuse ambiguous historical data instead of assigning it to an arbitrary school.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['classes','matieres','students','grades','absences','cahier_texte','school_config'] LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN school_id SET NOT NULL', t);
  END LOOP;
END $$;

-- Tenant coherence applies to service-role writes as well as browser writes.
DO $$ DECLARE item record; BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('matieres','classe_id','classes'), ('students','classe_id','classes'),
    ('grades','student_id','students'), ('grades','matiere_id','matieres'),
    ('absences','student_id','students'), ('absences','classe_id','classes'), ('absences','matiere_id','matieres'),
    ('cahier_texte','classe_id','classes'), ('cahier_texte','matiere_id','matieres')
  ) AS relations(tbl,col,target) LOOP
    -- A single composite relationship is required for unambiguous PostgREST embeds.
    DECLARE legacy record; BEGIN
      FOR legacy IN SELECT c.conname FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attname=item.col
        WHERE c.contype='f' AND c.conrelid=('public.'||item.tbl)::regclass
          AND c.confrelid=('public.'||item.target)::regclass AND c.conkey=ARRAY[a.attnum] LOOP
        EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I',item.tbl,legacy.conname);
      END LOOP;
    END;
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I',item.tbl,item.tbl||'_'||item.col||'_tenant_fk');
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I,school_id) REFERENCES public.%I(id,school_id) %s',
      item.tbl,item.tbl||'_'||item.col||'_tenant_fk',item.col,item.target,
      CASE WHEN (item.tbl='grades' AND item.col IN ('student_id','matiere_id')) OR (item.tbl='absences' AND item.col='student_id') THEN 'ON DELETE CASCADE' ELSE '' END);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.protect_student_history() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ BEGIN
  IF NEW.classe_id IS DISTINCT FROM OLD.classe_id AND (
    EXISTS(SELECT 1 FROM public.grades WHERE student_id=OLD.id) OR
    EXISTS(SELECT 1 FROM public.absences WHERE student_id=OLD.id)
  ) THEN RAISE EXCEPTION 'Cannot move a student with historical assessments' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS protect_student_history ON public.students;
CREATE TRIGGER protect_student_history BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.protect_student_history();

CREATE OR REPLACE FUNCTION public.validate_school_record() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE student_class uuid; subject_class uuid; field text; value numeric; entry jsonb;
BEGIN
  IF TG_TABLE_NAME IN ('grades','absences') THEN
    SELECT classe_id INTO student_class FROM public.students WHERE id=NEW.student_id;
    SELECT classe_id INTO subject_class FROM public.matieres WHERE id=NEW.matiere_id;
    IF student_class IS DISTINCT FROM subject_class THEN RAISE EXCEPTION 'Student and subject classes differ' USING ERRCODE='23514'; END IF;
    IF TG_TABLE_NAME='absences' THEN
      IF NEW.classe_id IS DISTINCT FROM student_class THEN RAISE EXCEPTION 'Invalid attendance class' USING ERRCODE='23514'; END IF;
    END IF;
  END IF;
  IF TG_TABLE_NAME='grades' THEN
    FOREACH field IN ARRAY ARRAY['interro1','interro2','interro3','dw','d1','d2','note_cm','note_cp','composition','note_orale','note_pratique'] LOOP
      value := (to_jsonb(NEW)->>field)::numeric;
      IF value IS NOT NULL AND (value < 0 OR value > 20 OR value::text='NaN') THEN RAISE EXCEPTION 'Invalid mark' USING ERRCODE='23514'; END IF;
    END LOOP;
    IF NEW.trimestre NOT BETWEEN 1 AND 3 OR NEW.evaluation_type NOT IN ('etape','composition') OR length(trim(NEW.period_label)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Invalid assessment' USING ERRCODE='23514'; END IF;
    IF NEW.compositions IS NOT NULL THEN
      IF jsonb_typeof(NEW.compositions)<>'array' OR jsonb_array_length(NEW.compositions)>36 THEN RAISE EXCEPTION 'Invalid compositions'; END IF;
      FOR entry IN SELECT * FROM jsonb_array_elements(NEW.compositions) LOOP
        IF entry <> 'null'::jsonb THEN
          IF jsonb_typeof(entry)<>'number' THEN RAISE EXCEPTION 'Invalid composition'; END IF;
          IF entry::text::numeric NOT BETWEEN 0 AND 20 THEN RAISE EXCEPTION 'Invalid composition'; END IF;
        END IF;
      END LOOP;
    END IF;
  END IF;
  IF TG_TABLE_NAME='cahier_texte' THEN
    SELECT classe_id INTO subject_class FROM public.matieres WHERE id=NEW.matiere_id;
    IF NEW.classe_id IS DISTINCT FROM subject_class THEN RAISE EXCEPTION 'Invalid lesson class' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NEW;
END $$;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['grades','absences','cahier_texte'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS validate_school_record ON public.%I',t);
    EXECUTE format('CREATE TRIGGER validate_school_record BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.validate_school_record()',t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$ BEGIN
  INSERT INTO public.profiles(id,email,prenom,nom,role)
  VALUES(NEW.id,NEW.email,left(NEW.raw_user_meta_data->>'prenom',120),left(NEW.raw_user_meta_data->>'nom',120),'parent') ON CONFLICT(id) DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.school_access(p_school uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin')
  OR EXISTS(SELECT 1 FROM public.profiles p JOIN public.schools s ON s.id=p.school_id
    WHERE p.id=auth.uid() AND s.id=p_school AND (s.status='active' OR (s.status='restricted' AND s.restricted_until<=now())))
$$;
CREATE OR REPLACE FUNCTION public.check_is_super_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$ SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='super_admin') $$;
CREATE OR REPLACE FUNCTION public.current_user_school_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$ SELECT school_id FROM public.profiles WHERE id=auth.uid() $$;
CREATE OR REPLACE FUNCTION public.check_is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$ SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin' AND public.school_access(school_id)) $$;
CREATE OR REPLACE FUNCTION public.check_is_teacher() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$ SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='teacher' AND public.school_access(school_id)) $$;
CREATE OR REPLACE FUNCTION public.manages_school(p_school uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  SELECT public.check_is_super_admin() OR (public.check_is_admin() AND p_school=public.current_user_school_id())
$$;
CREATE OR REPLACE FUNCTION public.can_teach(p_class uuid,p_subject uuid DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM public.classes c JOIN public.profiles p ON p.id=auth.uid()
    WHERE c.id=p_class AND public.school_access(c.school_id) AND (
      public.manages_school(c.school_id) OR (p.role='teacher' AND p.school_id=c.school_id
        AND p.classe_assignee ? c.nom AND (p_subject IS NULL OR EXISTS(
          SELECT 1 FROM public.matieres m WHERE m.id=p_subject AND m.classe_id=c.id AND p.matiere ? m.nom)))))
$$;
CREATE OR REPLACE FUNCTION public.can_read_student(p_student uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM public.students s WHERE s.id=p_student AND public.school_access(s.school_id)
    AND (s.parent_id=auth.uid() OR public.manages_school(s.school_id) OR public.can_teach(s.classe_id)))
$$;
CREATE OR REPLACE FUNCTION public.can_grade(p_student uuid,p_subject uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM public.students s JOIN public.matieres m ON m.classe_id=s.classe_id AND m.school_id=s.school_id
    WHERE s.id=p_student AND m.id=p_subject AND public.can_teach(s.classe_id,m.id))
$$;

-- Replace all previous permissive policies: PostgreSQL combines them with OR.
DO $$ DECLARE item record; t text; BEGIN
  FOR item IN SELECT tablename,policyname FROM pg_policies WHERE schemaname='public'
    AND tablename=ANY(ARRAY['schools','profiles','classes','matieres','students','grades','absences','cahier_texte','school_config','school_config_mt','bulletin_requests']) LOOP
    EXECUTE format('DROP POLICY %I ON public.%I',item.policyname,item.tablename);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['schools','profiles','classes','matieres','students','grades','absences','cahier_texte','school_config'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon,authenticated',t);
    -- Table-level revocation alone does not remove historical column privileges.
    DECLARE columns text; BEGIN
      SELECT string_agg(quote_ident(attname),',') INTO columns FROM pg_attribute
        WHERE attrelid=('public.'||t)::regclass AND attnum>0 AND NOT attisdropped;
      EXECUTE format('REVOKE SELECT (%1$s), INSERT (%1$s), UPDATE (%1$s), REFERENCES (%1$s) ON public.%2$I FROM anon,authenticated',columns,t);
    END;
    EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
  END LOOP;
END $$;

-- Public school discovery goes through the backend's active-only, minimal projection.
-- Keep the caller's own school visible even when blocked: AuthContext needs its status.
-- Restriction reasons/timestamps and admin contact details remain server-only.
GRANT SELECT(id,nom,abreviation,ville,pays,logo_url,status,restricted_until,created_at) ON public.schools TO authenticated;
CREATE POLICY schools_read ON public.schools FOR SELECT TO authenticated
  USING (id=public.current_user_school_id() OR public.check_is_super_admin());
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE(prenom,nom,matiere,classe_assignee) ON public.profiles TO authenticated;
CREATE POLICY profiles_read ON public.profiles FOR SELECT USING (id=auth.uid() OR (public.school_access(school_id) AND (role='teacher' OR public.manages_school(school_id))) OR public.check_is_super_admin());
CREATE POLICY profiles_update ON public.profiles FOR UPDATE USING(public.manages_school(school_id)) WITH CHECK(public.manages_school(school_id));

GRANT SELECT,INSERT,UPDATE,DELETE ON public.classes,public.matieres,public.school_config TO authenticated;
CREATE POLICY classes_read ON public.classes FOR SELECT USING(public.school_access(school_id));
CREATE POLICY classes_write ON public.classes FOR ALL USING(public.manages_school(school_id)) WITH CHECK(public.manages_school(school_id));
CREATE POLICY matieres_read ON public.matieres FOR SELECT USING(public.school_access(school_id));
CREATE POLICY matieres_write ON public.matieres FOR ALL USING(public.manages_school(school_id)) WITH CHECK(public.manages_school(school_id));
CREATE POLICY config_read ON public.school_config FOR SELECT USING(public.school_access(school_id));
CREATE POLICY config_write ON public.school_config FOR ALL USING(public.manages_school(school_id)) WITH CHECK(public.manages_school(school_id));

-- Legacy pin_code, when present, is intentionally excluded from all client grants.
GRANT SELECT(id,school_id,matricule,nom,prenom,classe_id,date_naissance,sexe,telephone_parent,parent_id,verify_token,created_at,updated_at) ON public.students TO authenticated;
GRANT UPDATE(nom,prenom,classe_id,date_naissance,sexe,telephone_parent) ON public.students TO authenticated;
CREATE POLICY students_read ON public.students FOR SELECT USING(public.can_read_student(id));
CREATE POLICY students_update ON public.students FOR UPDATE USING(public.manages_school(school_id)) WITH CHECK(public.manages_school(school_id));

GRANT SELECT,INSERT,UPDATE,DELETE ON public.grades,public.absences TO authenticated;
GRANT SELECT,DELETE ON public.cahier_texte TO authenticated;
GRANT INSERT(school_id,teacher_id,classe_id,matiere_id,date,heure,chapitre,resume,school_year) ON public.cahier_texte TO authenticated;
GRANT UPDATE(teacher_id,classe_id,matiere_id,date,heure,chapitre,resume,school_year) ON public.cahier_texte TO authenticated;
CREATE POLICY grades_read ON public.grades FOR SELECT USING(public.can_read_student(student_id));
CREATE POLICY grades_write ON public.grades FOR ALL USING(public.can_grade(student_id,matiere_id)) WITH CHECK(public.can_grade(student_id,matiere_id));
CREATE POLICY absences_read ON public.absences FOR SELECT USING(public.can_read_student(student_id));
CREATE POLICY absences_write ON public.absences FOR ALL USING(public.can_grade(student_id,matiere_id)) WITH CHECK(public.can_grade(student_id,matiere_id));
CREATE POLICY lessons_read ON public.cahier_texte FOR SELECT USING(public.school_access(school_id) AND (public.can_teach(classe_id) OR EXISTS(SELECT 1 FROM public.students s WHERE s.classe_id=cahier_texte.classe_id AND s.parent_id=auth.uid())));
CREATE POLICY lessons_insert ON public.cahier_texte FOR INSERT WITH CHECK(public.can_teach(classe_id,matiere_id) AND (teacher_id=auth.uid() OR public.manages_school(school_id)));
CREATE POLICY lessons_update ON public.cahier_texte FOR UPDATE USING(public.school_access(school_id) AND (public.manages_school(school_id) OR (teacher_id=auth.uid() AND created_at>now()-interval '12 hours')))
  WITH CHECK(public.can_teach(classe_id,matiere_id) AND (teacher_id=auth.uid() OR public.manages_school(school_id)));
CREATE POLICY lessons_delete ON public.cahier_texte FOR DELETE USING(public.school_access(school_id) AND (public.manages_school(school_id) OR (teacher_id=auth.uid() AND created_at>now()-interval '12 hours')));

CREATE TABLE IF NOT EXISTS public.matricule_counters (school_id uuid PRIMARY KEY REFERENCES public.schools(id), value integer NOT NULL DEFAULT 0);
REVOKE ALL ON public.matricule_counters FROM anon,authenticated;
GRANT ALL ON public.matricule_counters TO service_role;
CREATE OR REPLACE FUNCTION public.get_next_matricule_for_school(p_school_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE counter integer; abbreviation text; BEGIN
  SELECT abreviation INTO STRICT abbreviation FROM public.schools WHERE id=p_school_id;
  INSERT INTO public.matricule_counters(school_id,value)
    SELECT p_school_id,COALESCE(max(substring(matricule from '^([0-9]+)')::integer),0) FROM public.students WHERE school_id=p_school_id
    ON CONFLICT(school_id) DO NOTHING;
  UPDATE public.matricule_counters SET value=value+1 WHERE school_id=p_school_id RETURNING value INTO counter;
  IF counter>9999 THEN RAISE EXCEPTION 'Matricule capacity reached'; END IF;
  RETURN lpad(counter::text,4,'0')||' '||abbreviation||' '||to_char(current_date,'YY');
END $$;

CREATE TABLE IF NOT EXISTS public.rate_limit_counters (
  prefix text NOT NULL, key text NOT NULL,
  window_started_at timestamptz NOT NULL DEFAULT now(), count integer NOT NULL DEFAULT 0,
  PRIMARY KEY(prefix,key)
);
CREATE INDEX IF NOT EXISTS idx_rate_limit_counters_window ON public.rate_limit_counters(window_started_at);
ALTER TABLE public.rate_limit_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rate_limit_counters FROM anon,authenticated;
GRANT ALL ON public.rate_limit_counters TO service_role;
CREATE OR REPLACE FUNCTION public.consume_rate_limit(p_prefix text,p_key text,p_window_ms integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE current_count integer; window_interval interval; BEGIN
  IF p_prefix IS NULL OR p_key IS NULL OR p_window_ms IS NULL OR p_window_ms<1 OR p_window_ms>86400000 THEN
    RAISE EXCEPTION 'Invalid rate limit';
  END IF;
  window_interval := make_interval(secs => p_window_ms/1000.0);
  INSERT INTO public.rate_limit_counters(prefix,key,window_started_at,count)
    VALUES (p_prefix,left(p_key,200),now(),1)
  ON CONFLICT(prefix,key) DO UPDATE SET
    count=CASE WHEN public.rate_limit_counters.window_started_at<=now()-window_interval THEN 1 ELSE public.rate_limit_counters.count+1 END,
    window_started_at=CASE WHEN public.rate_limit_counters.window_started_at<=now()-window_interval THEN now() ELSE public.rate_limit_counters.window_started_at END
  RETURNING count INTO current_count;
  DELETE FROM public.rate_limit_counters WHERE prefix=p_prefix AND window_started_at<=now()-interval '1 day';
  RETURN current_count;
END $$;
REVOKE ALL ON FUNCTION public.consume_rate_limit(text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text,text,integer) TO service_role;

-- Assessment arithmetic shared with frontend/src/utils/GradeCalculator.js.
CREATE OR REPLACE FUNCTION public.calc_subject_avg(
  p_cycle text,p_interro1 numeric,p_interro2 numeric,p_interro3 numeric,p_dw numeric,p_d1 numeric,p_d2 numeric,
  p_note_cm numeric,p_note_cp numeric,p_composition numeric,p_eval_type text
) RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path=public,pg_temp AS $$
DECLARE interro numeric; coursework numeric; total numeric:=0; count integer:=0; BEGIN
  IF p_cycle IN ('primaire','maternelle') THEN
    IF p_eval_type='etape' THEN RETURN least(20,COALESCE(p_note_cm,0)+COALESCE(p_note_cp,0)); END IF;
    RETURN COALESCE(p_composition, (SELECT avg(v) FROM unnest(ARRAY[p_interro1,p_interro2,p_interro3]) v),0);
  END IF;
  SELECT avg(v) INTO interro FROM unnest(ARRAY[p_interro1,p_interro2,p_interro3]) v;
  SELECT avg(v) INTO coursework FROM unnest(ARRAY[interro,p_dw]) v;
  IF coursework IS NOT NULL THEN total:=total+coursework; count:=count+1; END IF;
  IF p_d1 IS NOT NULL THEN total:=total+p_d1; count:=count+1; END IF;
  IF p_d2 IS NOT NULL THEN total:=total+p_d2; count:=count+1; END IF;
  RETURN COALESCE(round(total/nullif(count,0),2),0);
END $$;

-- A dedicated internal function avoids public SECURITY DEFINER analytics without authorization.
CREATE OR REPLACE FUNCTION public.bulletin_stats_internal(p_student uuid,p_term integer,p_year text,p_period text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  WITH target AS (SELECT classe_id,school_id FROM public.students WHERE id=p_student),
  raw AS (
    SELECT g.student_id,g.matiere_id,m.coefficient,
      CASE WHEN c.cycle IN ('primaire','maternelle') AND jsonb_typeof(g.compositions)='array' AND jsonb_array_length(g.compositions)>0
        THEN COALESCE((SELECT round(avg(value::text::numeric),2) FROM jsonb_array_elements(g.compositions) WHERE jsonb_typeof(value)='number'),
          public.calc_subject_avg(c.cycle,g.interro1,g.interro2,g.interro3,g.dw,g.d1,g.d2,g.note_cm,g.note_cp,g.composition,g.evaluation_type))
        ELSE public.calc_subject_avg(c.cycle,g.interro1,g.interro2,g.interro3,g.dw,g.d1,g.d2,g.note_cm,g.note_cp,g.composition,g.evaluation_type) END AS mark
    FROM public.grades g JOIN public.students s ON s.id=g.student_id JOIN target t ON t.classe_id=s.classe_id AND t.school_id=s.school_id
      JOIN public.classes c ON c.id=s.classe_id JOIN public.matieres m ON m.id=g.matiere_id
    WHERE g.school_year=p_year AND g.evaluation_type='composition' AND g.trimestre=p_term AND (p_period IS NULL OR g.period_label=p_period)
  ), subjects AS (SELECT student_id,matiere_id,coefficient,round(avg(mark),2) AS mark FROM raw GROUP BY student_id,matiere_id,coefficient),
  averages AS (SELECT student_id,round(sum(mark*coefficient)/nullif(sum(coefficient),0),2) AS mark FROM subjects GROUP BY student_id),
  ranked AS (SELECT *,rank() OVER(ORDER BY mark DESC) AS position FROM averages),
  subject_stats AS (SELECT matiere_id,max(mark) AS max,min(mark) AS min FROM subjects GROUP BY matiere_id)
  SELECT jsonb_build_object('general_stats',jsonb_build_object(
    'effectif',(SELECT count(*) FROM ranked),'max_moyenne',(SELECT max(mark) FROM ranked),'min_moyenne',(SELECT min(mark) FROM ranked),
    'moyenne_generale',(SELECT mark FROM ranked WHERE student_id=p_student),'rang',(SELECT position FROM ranked WHERE student_id=p_student)),
    'subject_stats',COALESCE((SELECT jsonb_agg(to_jsonb(subject_stats)) FROM subject_stats),'[]'::jsonb))
$$;

-- Remove historical overloads explicitly; these functions are recreated below.
DROP FUNCTION IF EXISTS public.verify_bulletin(text,integer,text);
DROP FUNCTION IF EXISTS public.verify_bulletin(text,integer);
DROP FUNCTION IF EXISTS public.verify_bulletin_by_token(text,integer,text);
DROP FUNCTION IF EXISTS public.get_detailed_stats(uuid,integer);
DROP FUNCTION IF EXISTS public.get_detailed_stats(uuid,integer,text);
CREATE OR REPLACE FUNCTION public.get_detailed_stats(p_student_id uuid,p_trimestre integer,p_school_year text,p_period_label text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$ BEGIN
  IF NOT public.can_read_student(p_student_id) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  RETURN public.bulletin_stats_internal(p_student_id,p_trimestre,p_school_year,p_period_label);
END $$;

CREATE OR REPLACE FUNCTION public.verify_bulletin_by_token(p_token text,p_trimestre integer,p_school_year text,p_period_label text DEFAULT NULL)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE student record; stats jsonb; mark numeric; BEGIN
  IF p_token !~ '^[a-f0-9]{32}$' OR p_trimestre NOT BETWEEN 1 AND 3 THEN RETURN NULL; END IF;
  SELECT s.id,s.nom,s.prenom,s.matricule,c.nom AS classe INTO student FROM public.students s
    JOIN public.classes c ON c.id=s.classe_id JOIN public.schools e ON e.id=s.school_id
    WHERE s.verify_token=p_token AND (e.status='active' OR (e.status='restricted' AND e.restricted_until<=now()));
  IF NOT FOUND THEN RETURN NULL; END IF;
  stats:=public.bulletin_stats_internal(student.id,p_trimestre,p_school_year,p_period_label);
  mark:=(stats->'general_stats'->>'moyenne_generale')::numeric;
  IF mark IS NULL THEN RETURN NULL; END IF;
  RETURN json_build_object('studentNom',student.nom,'studentPrenom',student.prenom,'matricule',student.matricule,
    'classe',student.classe,'trimestre',p_trimestre,'schoolYear',p_school_year,'periodLabel',p_period_label,
    'moyenne',mark,'rang',(stats->'general_stats'->>'rang')||'/'||(stats->'general_stats'->>'effectif'),
    'appreciation',CASE WHEN mark>=18 THEN 'Excellent' WHEN mark>=16 THEN 'Très Bien' WHEN mark>=14 THEN 'Bien' WHEN mark>=12 THEN 'Assez Bien' WHEN mark>=10 THEN 'Passable' ELSE 'Insuffisant' END);
END $$;

CREATE OR REPLACE FUNCTION public.list_schools_with_stats() RETURNS SETOF jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  SELECT to_jsonb(s)||jsonb_build_object('student_count',(SELECT count(*) FROM public.students WHERE school_id=s.id),
    'teacher_count',(SELECT count(*) FROM public.profiles WHERE school_id=s.id AND role='teacher')) FROM public.schools s ORDER BY s.created_at DESC
$$;
CREATE OR REPLACE FUNCTION public.delete_school_account(p_school_id uuid,p_id uuid,p_kind text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE account uuid; BEGIN
  IF p_kind='students' THEN
    SELECT parent_id INTO account FROM public.students WHERE id=p_id AND school_id=p_school_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Student not found'; END IF;
    DELETE FROM public.students WHERE id=p_id AND school_id=p_school_id;
    IF EXISTS(SELECT 1 FROM public.students WHERE parent_id=account) THEN RETURN; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=account AND role='parent' AND school_id=p_school_id) THEN RETURN; END IF;
  ELSIF p_kind='teachers' THEN
    SELECT id INTO account FROM public.profiles WHERE id=p_id AND school_id=p_school_id AND role='teacher' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Teacher not found'; END IF;
  ELSE RAISE EXCEPTION 'Invalid account type'; END IF;
  DELETE FROM auth.users WHERE id=account;
END $$;
CREATE OR REPLACE FUNCTION public.delete_school_data(p_school_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE accounts uuid[]; BEGIN
  PERFORM 1 FROM public.schools WHERE id=p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'School not found'; END IF;
  IF EXISTS(SELECT 1 FROM public.students s JOIN public.profiles p ON p.id=s.parent_id
    WHERE p.school_id=p_school_id AND s.school_id<>p_school_id) THEN
    RAISE EXCEPTION 'Resolve cross-school account links before deleting the establishment';
  END IF;
  SELECT array_agg(id) INTO accounts FROM public.profiles WHERE school_id=p_school_id;
  DELETE FROM public.grades WHERE school_id=p_school_id;
  DELETE FROM public.absences WHERE school_id=p_school_id;
  DELETE FROM public.cahier_texte WHERE school_id=p_school_id;
  IF to_regclass('public.bulletin_requests') IS NOT NULL THEN EXECUTE 'DELETE FROM public.bulletin_requests WHERE school_id=$1' USING p_school_id; END IF;
  DELETE FROM public.students WHERE school_id=p_school_id;
  DELETE FROM public.matieres WHERE school_id=p_school_id;
  DELETE FROM public.classes WHERE school_id=p_school_id;
  DELETE FROM public.school_config WHERE school_id=p_school_id;
  IF to_regclass('public.school_config_mt') IS NOT NULL THEN EXECUTE 'DELETE FROM public.school_config_mt WHERE school_id=$1' USING p_school_id; END IF;
  DELETE FROM public.matricule_counters WHERE school_id=p_school_id;
  DELETE FROM auth.users WHERE id=ANY(accounts);
  DELETE FROM public.profiles WHERE school_id=p_school_id;
  DELETE FROM public.schools WHERE id=p_school_id;
END $$;

-- Legacy SECURITY DEFINER RPCs are denied even when left installed for compatibility.
DO $$ DECLARE f record; BEGIN
  FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname=ANY(ARRAY[
      'get_class_stats_for_bulletin','get_annual_stats','get_next_matricule','get_next_matricule_for_school',
      'bulletin_stats_internal','verify_bulletin_by_token','get_detailed_stats','delete_school_account','delete_school_data','list_schools_with_stats',
      'handle_new_user','school_access','check_is_super_admin','current_user_school_id','check_is_admin','check_is_teacher','manages_school','can_teach','can_read_student','can_grade']) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f.signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.signature);
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION public.school_access(uuid),public.check_is_super_admin(),public.current_user_school_id(),public.check_is_admin(),public.check_is_teacher(),public.manages_school(uuid),public.can_teach(uuid,uuid),public.can_read_student(uuid),public.can_grade(uuid,uuid),public.get_detailed_stats(uuid,integer,text,text) TO authenticated;

CREATE INDEX IF NOT EXISTS idx_profiles_school ON public.profiles(school_id);
CREATE INDEX IF NOT EXISTS idx_students_school_class ON public.students(school_id,classe_id);
CREATE INDEX IF NOT EXISTS idx_grades_school_year ON public.grades(school_id,school_year,trimestre);
CREATE INDEX IF NOT EXISTS idx_absences_school_date ON public.absences(school_id,date);
CREATE INDEX IF NOT EXISTS idx_lessons_school_date ON public.cahier_texte(school_id,date);
COMMIT;
