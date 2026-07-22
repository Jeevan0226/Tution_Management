'use client';

import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { supabase } from '@/lib/supabase/client';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart3, TrendingUp, Users, CalendarCheck } from 'lucide-react';
import { StatCard } from '@/components/stat-card';

const CHART_COLORS = ['hsl(221 83% 53%)', 'hsl(142 71% 45%)', 'hsl(38 92% 50%)', 'hsl(199 89% 48%)', 'hsl(280 65% 60%)'];

export default function AnalyticsPage() {
  const [data, setData] = useState<{
    weeklyAttendance: { day: string; present: number; absent: number }[];
    subjectPerformance: { subject: string; avg: number }[];
    feeTrend: { month: string; amount: number }[];
    batchDistribution: { name: string; value: number }[];
    totalStudents: number;
    totalBatches: number;
    avgAttendance: number;
    totalCollected: number;
    loading: boolean;
  }>({
    weeklyAttendance: [],
    subjectPerformance: [],
    feeTrend: [],
    batchDistribution: [],
    totalStudents: 0,
    totalBatches: 0,
    avgAttendance: 0,
    totalCollected: 0,
    loading: true,
  });

  useEffect(() => {
    (async () => {
      const { data: students } = await supabase.from('students').select('id, name');
      const { data: batches } = await supabase.from('batches').select('id, name, subject');
      const { data: enrollments } = await supabase.from('student_enrollments').select('batch_id');
      const { data: allAttendance } = await supabase.from('attendance').select('date, status, student_id');
      const { data: payments } = await supabase.from('payments').select('amount, paid_on');
      const { data: marks } = await supabase.from('marks').select('marks_obtained, test_id');
      const { data: tests } = await supabase.from('tests').select('id, subject, max_marks');

      // Weekly attendance (last 7 days)
      const weekMap: Record<string, { present: number; absent: number }> = {};
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        weekMap[d.toISOString().slice(0, 10)] = { present: 0, absent: 0 };
      }
      allAttendance?.forEach((a) => {
        const ds = a.date;
        if (weekMap[ds]) {
          if (a.status === 'present') weekMap[ds].present++;
          else if (a.status === 'absent') weekMap[ds].absent++;
        }
      });
      const weeklyAttendance = Object.entries(weekMap).map(([ds, v]) => ({
        day: new Date(ds).toLocaleDateString('en-US', { weekday: 'short' }),
        present: v.present,
        absent: v.absent,
      }));

      // Average attendance overall
      const totalAtt = allAttendance?.length || 0;
      const presentTotal = allAttendance?.filter((a) => a.status === 'present').length || 0;
      const avgAttendance = totalAtt > 0 ? Math.round((presentTotal / totalAtt) * 100) : 0;

      // Subject performance
      const testMap: Record<string, { subject: string | null; max: number }> = {};
      tests?.forEach((t) => (testMap[t.id] = { subject: t.subject, max: t.max_marks }));
      const subjScores: Record<string, { total: number; count: number }> = {};
      marks?.forEach((m) => {
        const t = testMap[m.test_id];
        if (!t || !t.subject) return;
        const pct = t.max ? (Number(m.marks_obtained) / t.max) * 100 : 0;
        if (!subjScores[t.subject]) subjScores[t.subject] = { total: 0, count: 0 };
        subjScores[t.subject].total += pct;
        subjScores[t.subject].count++;
      });
      const subjectPerformance = Object.entries(subjScores).map(([subject, v]) => ({
        subject,
        avg: Math.round(v.total / v.count),
      }));

      // Fee trend (last 6 months)
      const now = new Date();
      const feeTrend: { month: string; amount: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const start = d.toISOString().slice(0, 10);
        const end = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10);
        const monthPay = payments?.filter((p) => p.paid_on >= start && p.paid_on <= end);
        feeTrend.push({
          month: d.toLocaleDateString('en-US', { month: 'short' }),
          amount: monthPay?.reduce((s, p) => s + Number(p.amount), 0) || 0,
        });
      }

      // Batch distribution
      const batchCount: Record<string, number> = {};
      enrollments?.forEach((e) => {
        const b = batches?.find((bt) => bt.id === e.batch_id);
        const name = b?.name || 'Unassigned';
        batchCount[name] = (batchCount[name] || 0) + 1;
      });
      const batchDistribution = Object.entries(batchCount).map(([name, value]) => ({ name, value }));

      const totalCollected = payments?.reduce((s, p) => s + Number(p.amount), 0) || 0;

      setData({
        weeklyAttendance,
        subjectPerformance,
        feeTrend,
        batchDistribution,
        totalStudents: students?.length || 0,
        totalBatches: batches?.length || 0,
        avgAttendance,
        totalCollected,
        loading: false,
      });
    })();
  }, []);

  if (data.loading) {
    return (
      <div className="p-8 text-muted-foreground">Loading analytics…</div>
    );
  }

  const hasAnyData =
    data.weeklyAttendance.some((d) => d.present + d.absent > 0) ||
    data.subjectPerformance.length > 0 ||
    data.feeTrend.some((d) => d.amount > 0) ||
    data.batchDistribution.length > 0;

  return (
    <div className="space-y-6 p-6 lg:p-8 animate-fade-in">
      <PageHeader title="Analytics" description="Insights across your tuition" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Students" value={data.totalStudents} icon={Users} accent="primary" />
        <StatCard label="Total Batches" value={data.totalBatches} icon={BarChart3} accent="accent" />
        <StatCard label="Avg Attendance" value={`${data.avgAttendance}%`} icon={CalendarCheck} accent="success" />
        <StatCard label="Total Collected" value={`₹${data.totalCollected.toLocaleString('en-IN')}`} icon={TrendingUp} accent="warning" />
      </div>

      {!hasAnyData ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-16">
          <BarChart3 className="h-10 w-10 text-muted-foreground/50" />
          <p className="mt-4 text-sm text-muted-foreground">
            Not enough data yet. Add students, mark attendance, and record fees to see analytics.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Weekly Attendance */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Weekly Attendance</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data.weeklyAttendance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                      fontSize: '13px',
                    }}
                  />
                  <Bar dataKey="present" fill="hsl(142 71% 45%)" radius={[4, 4, 0, 0]} name="Present" />
                  <Bar dataKey="absent" fill="hsl(0 84% 60%)" radius={[4, 4, 0, 0]} name="Absent" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Fee Collection Trend */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Fee Collection (6 months)</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={data.feeTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                      fontSize: '13px',
                    }}
                    formatter={(v: number) => [`₹${v.toLocaleString('en-IN')}`, 'Collected']}
                  />
                  <Line
                    type="monotone"
                    dataKey="amount"
                    stroke="hsl(221 83% 53%)"
                    strokeWidth={2.5}
                    dot={{ fill: 'hsl(221 83% 53%)', r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Subject Performance */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Subject Performance (avg %)</CardTitle>
            </CardHeader>
            <CardContent>
              {data.subjectPerformance.length === 0 ? (
                <p className="py-16 text-center text-sm text-muted-foreground">No marks recorded yet.</p>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={data.subjectPerformance} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis type="number" domain={[0, 100]} stroke="hsl(var(--muted-foreground))" fontSize={12} />
                    <YAxis type="category" dataKey="subject" stroke="hsl(var(--muted-foreground))" fontSize={12} width={90} />
                    <Tooltip
                      contentStyle={{
                        background: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                        fontSize: '13px',
                      }}
                      formatter={(v: number) => [`${v}%`, 'Avg Score']}
                    />
                    <Bar dataKey="avg" fill="hsl(199 89% 48%)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Batch Distribution */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Students per Batch</CardTitle>
            </CardHeader>
            <CardContent>
              {data.batchDistribution.length === 0 ? (
                <p className="py-16 text-center text-sm text-muted-foreground">No enrollments yet.</p>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={data.batchDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={90}
                      innerRadius={50}
                      paddingAngle={3}
                    >
                      {data.batchDistribution.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                        fontSize: '13px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
