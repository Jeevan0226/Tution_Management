'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Users,
  CalendarCheck,
  Wallet,
  ClipboardList,
  UserPlus,
  CalendarPlus,
  Receipt,
  Megaphone,
  ArrowRight,
  Clock,
} from 'lucide-react';

export default function DashboardPage() {
  const [stats, setStats] = useState({
    students: 0,
    presentToday: 0,
    absentToday: 0,
    pendingFees: 0,
    pendingAmount: 0,
    upcomingTests: [] as { id: string; title: string; test_date: string; subject: string | null }[],
    recentAnnouncements: [] as { id: string; title: string; created_at: string }[],
    batches: 0,
  collectedThisMonth: 0,
  lowAttendance: [] as { name: string; pct: number }[],
  loading: true,
  hasData: false,
  today: new Date().toISOString().slice(0, 10),
  monthLabel: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  greeting: '',
  userName: '',
  todayName: new Date().toLocaleDateString('en-US', { weekday: 'long' }),
  todayDate: new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short' }),
});

  useEffect(() => {
    (async () => {
      const hour = new Date().getHours();
      const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

      const { data: userData } = await supabase.auth.getUser();
      const email = userData.user?.email || '';
      const userName = email.split('@')[0].replace(/[._-]/g, ' ');

      const { data: students } = await supabase.from('students').select('id, name');
      const { data: batches } = await supabase.from('batches').select('id, name, subject, schedule, monthly_fee');

      const today = new Date().toISOString().slice(0, 10);

      const { data: attendanceToday } = await supabase
        .from('attendance')
        .select('id, student_id, status')
        .eq('date', today);

      const presentToday = attendanceToday?.filter((a) => a.status === 'present').length || 0;
      const absentToday = attendanceToday?.filter((a) => a.status === 'absent').length || 0;

      const { data: fees } = await supabase.from('fees').select('id, amount, status, month_date');
      const pendingFees = fees?.filter((f) => f.status !== 'paid') || [];
      const pendingAmount = pendingFees.reduce((sum, f) => sum + Number(f.amount), 0);

      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
      const { data: monthPayments } = await supabase
        .from('payments')
        .select('amount, paid_on')
        .gte('paid_on', monthStart);
      const collectedThisMonth = monthPayments?.reduce((sum, p) => sum + Number(p.amount), 0) || 0;

      const { data: tests } = await supabase
        .from('tests')
        .select('id, title, test_date, subject')
        .gte('test_date', today)
        .order('test_date', { ascending: true })
        .limit(5);

      const { data: announcements } = await supabase
        .from('announcements')
        .select('id, title, created_at')
        .order('created_at', { ascending: false })
        .limit(5);

      // Low attendance: students below 75% over last 30 days
      const thirtyAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      const { data: recentAtt } = await supabase
        .from('attendance')
        .select('student_id, status')
        .gte('date', thirtyAgo);

      const attByStudent: Record<string, { total: number; present: number }> = {};
      recentAtt?.forEach((a) => {
        if (!attByStudent[a.student_id]) attByStudent[a.student_id] = { total: 0, present: 0 };
        attByStudent[a.student_id].total++;
        if (a.status === 'present') attByStudent[a.student_id].present++;
      });
      const lowAttendance = Object.entries(attByStudent)
        .map(([sid, v]) => {
          const s = students?.find((st) => st.id === sid);
          return { name: s?.name || 'Unknown', pct: v.total ? Math.round((v.present / v.total) * 100) : 0 };
        })
        .filter((s) => s.pct < 75 && s.pct > 0)
        .sort((a, b) => a.pct - b.pct)
        .slice(0, 5);

      // Weekly attendance for last 7 days
      const weekAgo = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
      const { data: weekAtt } = await supabase
        .from('attendance')
        .select('date, status')
        .gte('date', weekAgo);
      const weekMap: Record<string, { present: number; absent: number }> = {};
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const ds = d.toISOString().slice(0, 10);
        weekMap[ds] = { present: 0, absent: 0 };
      }
      weekAtt?.forEach((a) => {
        if (weekMap[a.date]) {
          if (a.status === 'present') weekMap[a.date].present++;
          else weekMap[a.date].absent++;
        }
      });
      const weeklyAttendance = Object.entries(weekMap).map(([ds, v]) => ({
        day: new Date(ds).toLocaleDateString('en-US', { weekday: 'short' }),
        present: v.present,
        absent: v.absent,
      }));

      const hasData = (students?.length || 0) > 0 || (batches?.length || 0) > 0;

      setStats({
        students: students?.length || 0,
        presentToday,
        absentToday,
        pendingFees: pendingFees.length,
        pendingAmount,
        upcomingTests: tests || [],
        recentAnnouncements: announcements || [],
        batches: batches?.length || 0,
        collectedThisMonth,
        lowAttendance,
        loading: false,
        hasData,
        today,
        monthLabel: now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        greeting,
        userName,
        todayName: now.toLocaleDateString('en-US', { weekday: 'long' }),
        todayDate: now.toLocaleDateString('en-US', { day: 'numeric', month: 'short' }),
      });
    })();
  }, []);

  if (stats.loading) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="text-muted-foreground">Loading dashboard…</div>
      </div>
    );
  }

  const quickActions = [
    { label: 'Add Student', href: '/app/students?action=new', icon: UserPlus },
    { label: 'Mark Attendance', href: '/app/attendance', icon: CalendarPlus },
    { label: 'Record Fee', href: '/app/fees', icon: Receipt },
    { label: 'New Test', href: '/app/tests', icon: ClipboardList },
    { label: 'Announcement', href: '/app/announcements', icon: Megaphone },
  ];

  return (
    <div className="space-y-8 p-6 lg:p-8 animate-fade-in">
      {/* Greeting */}
      <div className="relative overflow-hidden rounded-2xl bg-primary p-6 text-primary-foreground sm:p-8">
        <div className="grid-bg absolute inset-0 opacity-20" />
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-accent/30 blur-3xl" />
        <div className="relative z-10">
          <p className="text-sm text-primary-foreground/80">{stats.todayName}, {stats.todayDate}</p>
          <h1 className="mt-1 font-display text-2xl font-bold capitalize sm:text-3xl">
            {stats.greeting}, {stats.userName}
          </h1>
          <p className="mt-2 max-w-lg text-primary-foreground/80">
            {stats.hasData
              ? "Here's what's happening with your tuition today."
              : 'Welcome! Start by adding your first student and batch to get going.'}
          </p>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Students" value={stats.students} icon={Users} accent="primary" />
        <StatCard
          label="Present Today"
          value={stats.presentToday}
          icon={CalendarCheck}
          accent="success"
          trend={`${stats.absentToday} absent today`}
        />
        <StatCard
          label="Pending Fees"
          value={stats.pendingFees}
          icon={Wallet}
          accent="warning"
          trend={`₹${stats.pendingAmount.toLocaleString('en-IN')} due`}
        />
        <StatCard
          label={`Collected · ${stats.monthLabel}`}
          value={`₹${stats.collectedThisMonth.toLocaleString('en-IN')}`}
          icon={Wallet}
          accent="accent"
        />
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-2">
        {quickActions.map((a) => {
          const Icon = a.icon;
          return (
            <Link key={a.href} href={a.href}>
              <Button variant="outline" className="gap-2">
                <Icon className="h-4 w-4" />
                {a.label}
              </Button>
            </Link>
          );
        })}
      </div>

      {/* Two-column layout */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Upcoming tests */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Upcoming Tests</CardTitle>
            <Link href="/app/tests">
              <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {stats.upcomingTests.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No upcoming tests scheduled.
              </p>
            ) : (
              <div className="space-y-2">
                {stats.upcomingTests.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-lg border p-3 transition-colors hover:bg-secondary/50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <ClipboardList className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-medium">{t.title}</p>
                        <p className="text-sm text-muted-foreground">
                          {t.subject || 'General'} · {new Date(t.test_date).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
                        </p>
                      </div>
                    </div>
                    <Badge variant="secondary">
                      <Clock className="mr-1 h-3 w-3" />
                      {Math.ceil((new Date(t.test_date).getTime() - Date.now()) / 86400000)}d
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Low attendance alert */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Attendance Alerts</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.lowAttendance.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                All students above 75% attendance.
              </p>
            ) : (
              <div className="space-y-2">
                {stats.lowAttendance.map((s, i) => (
                  <div key={i} className="flex items-center justify-between rounded-lg border p-3">
                    <span className="text-sm font-medium">{s.name}</span>
                    <Badge variant={s.pct < 50 ? 'destructive' : 'secondary'} className={s.pct >= 50 ? 'bg-warning/10 text-warning' : ''}>{s.pct}%</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent announcements */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">Recent Announcements</CardTitle>
          <Link href="/app/announcements">
            <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          {stats.recentAnnouncements.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No announcements yet.
            </p>
          ) : (
            <div className="space-y-2">
              {stats.recentAnnouncements.map((a) => (
                <div key={a.id} className="flex items-center gap-3 rounded-lg border p-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 text-accent">
                    <Megaphone className="h-4 w-4" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium">{a.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(a.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
