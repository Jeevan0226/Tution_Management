export type Batch = {
  id: string;
  user_id: string;
  name: string;
  subject: string | null;
  grade: string | null;
  schedule: string | null;
  monthly_fee: number | null;
  created_at: string;
};

export type Student = {
  id: string;
  user_id: string;
  name: string;
  roll_no: string | null;
  grade: string | null;
  phone: string | null;
  parent_name: string | null;
  parent_phone: string | null;
  parent_email: string | null;
  address: string | null;
  notes: string | null;
  joined_at: string | null;
  created_at: string;
};

export type Enrollment = {
  id: string;
  student_id: string;
  batch_id: string;
  enrolled_at: string;
};

export type Attendance = {
  id: string;
  student_id: string;
  batch_id: string | null;
  date: string;
  status: 'present' | 'absent' | 'late';
  created_at: string;
};

export type Fee = {
  id: string;
  student_id: string;
  batch_id: string | null;
  month_date: string;
  amount: number;
  status: 'pending' | 'paid' | 'partial';
  created_at: string;
};

export type Payment = {
  id: string;
  fee_id: string;
  amount: number;
  paid_on: string;
  method: string | null;
  note: string | null;
  created_at: string;
};

export type Test = {
  id: string;
  user_id: string;
  batch_id: string | null;
  title: string;
  subject: string | null;
  test_date: string;
  max_marks: number;
  created_at: string;
};

export type Mark = {
  id: string;
  test_id: string;
  student_id: string;
  marks_obtained: number;
  created_at: string;
};

export type Announcement = {
  id: string;
  user_id: string;
  title: string;
  message: string;
  audience: string | null;
  batch_id: string | null;
  created_at: string;
};

export type StudentWithEnrollments = Student & {
  student_enrollments?: { batch_id: string }[];
};
