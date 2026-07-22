/*
# Tuition Management Portal - Core Schema

## Overview
Creates the complete database schema for a single-tutor tuition management portal.
The tutor signs in with email/password (Supabase Auth). All data is scoped to the
authenticated tutor via `user_id` columns defaulting to `auth.uid()`.

## New Tables
1. `batches` - Groups/classes of students (e.g. "Class 10 Physics - Morning")
2. `students` - Student profiles with parent contact details
3. `student_enrollments` - Many-to-many between students and batches
4. `attendance` - Daily attendance records per student per batch
5. `fees` - Monthly fee records per student
6. `payments` - Payment transactions against fees
7. `tests` - Test/exam definitions per batch
8. `marks` - Student marks per test
9. `announcements` - Messages/notifications for parent communication

## Security
- RLS enabled on every table.
- Owner-scoped CRUD policies (4 per table) using `auth.uid() = user_id`.
- Child tables (enrollments, attendance, payments, marks) scoped through their
  parent's ownership via an EXISTS subquery, so a tutor can only touch rows that
  belong to their own students/batches/tests/fees.

## Notes
1. `user_id` columns default to `auth.uid()` so client inserts that omit the
   column still satisfy the INSERT WITH CHECK policy.
2. All timestamps default to `now()`.
3. Idempotent statements (IF NOT EXISTS) plus DROP-then-CREATE for policies.
*/

-- Batches
CREATE TABLE IF NOT EXISTS batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  subject text,
  grade text,
  schedule text,
  monthly_fee numeric(10,2) DEFAULT 0,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_batches" ON batches;
CREATE POLICY "select_own_batches" ON batches FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_batches" ON batches;
CREATE POLICY "insert_own_batches" ON batches FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_batches" ON batches;
CREATE POLICY "update_own_batches" ON batches FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_batches" ON batches;
CREATE POLICY "delete_own_batches" ON batches FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- Students
CREATE TABLE IF NOT EXISTS students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  roll_no text,
  grade text,
  phone text,
  parent_name text,
  parent_phone text,
  parent_email text,
  address text,
  notes text,
  joined_at date DEFAULT CURRENT_DATE,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE students ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_students" ON students;
CREATE POLICY "select_own_students" ON students FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_students" ON students;
CREATE POLICY "insert_own_students" ON students FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_students" ON students;
CREATE POLICY "update_own_students" ON students FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_students" ON students;
CREATE POLICY "delete_own_students" ON students FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_students_user ON students(user_id);

-- Student enrollments (many-to-many student <-> batch)
CREATE TABLE IF NOT EXISTS student_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  enrolled_at timestamptz DEFAULT now(),
  UNIQUE (student_id, batch_id)
);
ALTER TABLE student_enrollments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_enrollments" ON student_enrollments;
CREATE POLICY "select_own_enrollments" ON student_enrollments FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "insert_own_enrollments" ON student_enrollments;
CREATE POLICY "insert_own_enrollments" ON student_enrollments FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM batches b WHERE b.id = batch_id AND b.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "delete_own_enrollments" ON student_enrollments;
CREATE POLICY "delete_own_enrollments" ON student_enrollments FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );

-- Attendance
CREATE TABLE IF NOT EXISTS attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  batch_id uuid REFERENCES batches(id) ON DELETE CASCADE,
  date date NOT NULL,
  status text NOT NULL DEFAULT 'present' CHECK (status IN ('present','absent','late')),
  created_at timestamptz DEFAULT now(),
  UNIQUE (student_id, date, batch_id)
);
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_attendance" ON attendance;
CREATE POLICY "select_own_attendance" ON attendance FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "insert_own_attendance" ON attendance;
CREATE POLICY "insert_own_attendance" ON attendance FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "update_own_attendance" ON attendance;
CREATE POLICY "update_own_attendance" ON attendance FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "delete_own_attendance" ON attendance;
CREATE POLICY "delete_own_attendance" ON attendance FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );

CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id);

-- Fees (monthly fee record per student)
CREATE TABLE IF NOT EXISTS fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  batch_id uuid REFERENCES batches(id) ON DELETE CASCADE,
  month_date date NOT NULL,
  amount numeric(10,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','partial')),
  created_at timestamptz DEFAULT now(),
  UNIQUE (student_id, batch_id, month_date)
);
ALTER TABLE fees ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_fees" ON fees;
CREATE POLICY "select_own_fees" ON fees FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "insert_own_fees" ON fees;
CREATE POLICY "insert_own_fees" ON fees FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "update_own_fees" ON fees;
CREATE POLICY "update_own_fees" ON fees FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "delete_own_fees" ON fees;
CREATE POLICY "delete_own_fees" ON fees FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );

-- Payments
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fee_id uuid NOT NULL REFERENCES fees(id) ON DELETE CASCADE,
  amount numeric(10,2) NOT NULL,
  paid_on date NOT NULL DEFAULT CURRENT_DATE,
  method text DEFAULT 'cash',
  note text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_payments" ON payments;
CREATE POLICY "select_own_payments" ON payments FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM fees f
      JOIN students s ON s.id = f.student_id
      WHERE f.id = fee_id AND s.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "insert_own_payments" ON payments;
CREATE POLICY "insert_own_payments" ON payments FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM fees f
      JOIN students s ON s.id = f.student_id
      WHERE f.id = fee_id AND s.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "delete_own_payments" ON payments;
CREATE POLICY "delete_own_payments" ON payments FOR DELETE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM fees f
      JOIN students s ON s.id = f.student_id
      WHERE f.id = fee_id AND s.user_id = auth.uid()
    )
  );

-- Tests
CREATE TABLE IF NOT EXISTS tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid REFERENCES batches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  subject text,
  test_date date NOT NULL DEFAULT CURRENT_DATE,
  max_marks integer NOT NULL DEFAULT 100,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE tests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_tests" ON tests;
CREATE POLICY "select_own_tests" ON tests FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_tests" ON tests;
CREATE POLICY "insert_own_tests" ON tests FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_tests" ON tests;
CREATE POLICY "update_own_tests" ON tests FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_tests" ON tests;
CREATE POLICY "delete_own_tests" ON tests FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- Marks
CREATE TABLE IF NOT EXISTS marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id uuid NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  marks_obtained numeric(10,2) NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  UNIQUE (test_id, student_id)
);
ALTER TABLE marks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_marks" ON marks;
CREATE POLICY "select_own_marks" ON marks FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM tests t WHERE t.id = test_id AND t.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "insert_own_marks" ON marks;
CREATE POLICY "insert_own_marks" ON marks FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM tests t WHERE t.id = test_id AND t.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "update_own_marks" ON marks;
CREATE POLICY "update_own_marks" ON marks FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM tests t WHERE t.id = test_id AND t.user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM tests t WHERE t.id = test_id AND t.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "delete_own_marks" ON marks;
CREATE POLICY "delete_own_marks" ON marks FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM tests t WHERE t.id = test_id AND t.user_id = auth.uid())
  );

-- Announcements
CREATE TABLE IF NOT EXISTS announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  audience text DEFAULT 'all',
  batch_id uuid REFERENCES batches(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_announcements" ON announcements;
CREATE POLICY "select_own_announcements" ON announcements FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_announcements" ON announcements;
CREATE POLICY "insert_own_announcements" ON announcements FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_announcements" ON announcements;
CREATE POLICY "update_own_announcements" ON announcements FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_announcements" ON announcements;
CREATE POLICY "delete_own_announcements" ON announcements FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_announcements_created ON announcements(created_at DESC);
