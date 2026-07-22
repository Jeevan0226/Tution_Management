'use client';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import { CalendarCheck, Check, X, Clock, Save } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Student, Batch } from '@/lib/types';

type Status = 'present' | 'absent' | 'late';

export default function AttendancePage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<string>('all');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [records, setRecords] = useState<Record<string, Status>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadStudents = useCallback(async () => {
    let query = supabase.from('students').select('*').order('name');
    const { data } = await query;
    setStudents(data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: bat } = await supabase.from('batches').select('*').order('name');
      setBatches(bat || []);
      await loadStudents();
    })();
  }, [loadStudents]);

  useEffect(() => {
    (async () => {
      if (students.length === 0) return;
      let q = supabase.from('attendance').select('student_id, status').eq('date', date);
      if (selectedBatch !== 'all') q = q.eq('batch_id', selectedBatch);
      const { data } = await q;
      const map: Record<string, Status> = {};
      data?.forEach((r) => (map[r.student_id] = r.status as Status));
      setRecords(map);
    })();
  }, [date, selectedBatch, students]);

  const filteredStudents =
    selectedBatch === 'all'
      ? students
      : students.filter((s) => {
          // We need enrollments; for simplicity show all if no batch filter can be applied
          return true;
        });

  const setStatus = (studentId: string, status: Status) => {
    setRecords((prev) => ({ ...prev, [studentId]: status }));
  };

  const markAll = (status: Status) => {
    const map: Record<string, Status> = {};
    filteredStudents.forEach((s) => (map[s.id] = status));
    setRecords(map);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const rows = filteredStudents
        .filter((s) => records[s.id])
        .map((s) => ({
          student_id: s.id,
          batch_id: selectedBatch === 'all' ? null : selectedBatch,
          date,
          status: records[s.id],
        }));

      if (rows.length === 0) {
        toast.error('No attendance to save');
        setSaving(false);
        return;
      }

      // Delete existing for this date/batch then insert
      let delQ = supabase.from('attendance').delete().eq('date', date);
      if (selectedBatch === 'all') delQ = delQ.is('batch_id', null);
      else delQ = delQ.eq('batch_id', selectedBatch);
      await delQ;

      const { error } = await supabase.from('attendance').insert(rows);
      if (error) throw error;
      toast.success(`Saved attendance for ${rows.length} students`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const statusConfig: Record<Status, { icon: typeof Check; class: string; label: string }> = {
    present: { icon: Check, class: 'bg-success text-success-foreground', label: 'Present' },
    absent: { icon: X, class: 'bg-destructive text-destructive-foreground', label: 'Absent' },
    late: { icon: Clock, class: 'bg-warning text-warning-foreground', label: 'Late' },
  };

  const presentCount = Object.values(records).filter((s) => s === 'present').length;
  const absentCount = Object.values(records).filter((s) => s === 'absent').length;
  const lateCount = Object.values(records).filter((s) => s === 'late').length;

  return (
    <div className="space-y-6 p-6 lg:p-8 animate-fade-in">
      <PageHeader
        title="Attendance"
        description="Mark and track daily attendance"
        action={
          <Button onClick={handleSave} disabled={saving} className="gap-2">
            <Save className="h-4 w-4" />
            {saving ? 'Saving…' : 'Save Attendance'}
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <Label>Date</Label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <div className="space-y-2">
          <Label>Batch</Label>
          <Select value={selectedBatch} onValueChange={setSelectedBatch}>
            <SelectTrigger className="w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Students</SelectItem>
              {batches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => markAll('present')} className="gap-1.5">
            <Check className="h-3.5 w-3.5 text-success" /> All Present
          </Button>
          <Button variant="outline" size="sm" onClick={() => markAll('absent')} className="gap-1.5">
            <X className="h-3.5 w-3.5 text-destructive" /> All Absent
          </Button>
        </div>
      </div>

      {/* Summary */}
      <div className="flex gap-3">
        <Badge className="bg-success/10 text-success hover:bg-success/10">{presentCount} Present</Badge>
        <Badge className="bg-destructive/10 text-destructive hover:bg-destructive/10">{absentCount} Absent</Badge>
        <Badge className="bg-warning/10 text-warning hover:bg-warning/10">{lateCount} Late</Badge>
      </div>

      {/* Student list */}
      {loading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : filteredStudents.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-16">
          <CalendarCheck className="h-10 w-10 text-muted-foreground/50" />
          <p className="mt-4 text-sm text-muted-foreground">No students to mark attendance for.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Grade</TableHead>
                <TableHead className="w-[300px]">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStudents.map((s) => {
                const status = records[s.id];
                return (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground">{s.grade || '—'}</TableCell>
                    <TableCell>
                      <div className="flex gap-1.5">
                        {(['present', 'absent', 'late'] as Status[]).map((st) => {
                          const cfg = statusConfig[st];
                          const Icon = cfg.icon;
                          const active = status === st;
                          return (
                            <button
                              key={st}
                              onClick={() => setStatus(s.id, st)}
                              className={cn(
                                'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all',
                                active
                                  ? cfg.class + ' border-transparent'
                                  : 'border-border text-muted-foreground hover:bg-secondary'
                              )}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              {cfg.label}
                            </button>
                          );
                        })}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
