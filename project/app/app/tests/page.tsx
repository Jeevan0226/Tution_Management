'use client';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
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
import { ClipboardList, Plus, Pencil, Trash2, Trophy, Save } from 'lucide-react';
import type { Test, Student, Batch, Mark } from '@/lib/types';

export default function TestsPage() {
  const [tests, setTests] = useState<(Test & { batch_name?: string; student_count: number })[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Test | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    subject: '',
    batch_id: '',
    test_date: new Date().toISOString().slice(0, 10),
    max_marks: '100',
  });

  // Marks dialog
  const [marksDialogOpen, setMarksDialogOpen] = useState(false);
  const [selectedTest, setSelectedTest] = useState<Test | null>(null);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [savingMarks, setSavingMarks] = useState(false);

  const loadTests = useCallback(async () => {
    const { data: bat } = await supabase.from('batches').select('*').order('name');
    setBatches(bat || []);

    const { data: studs } = await supabase.from('students').select('*').order('name');
    setStudents(studs || []);

    const { data: testData } = await supabase.from('tests').select('*').order('test_date', { ascending: false });
    const { data: marksData } = await supabase.from('marks').select('test_id, student_id, marks_obtained');

    const marksByTest: Record<string, number> = {};
    marksData?.forEach((m) => (marksByTest[m.test_id] = (marksByTest[m.test_id] || 0) + 1));

    const testsWithMeta = (testData || []).map((t) => ({
      ...t,
      batch_name: bat?.find((b) => b.id === t.batch_id)?.name || '—',
      student_count: marksByTest[t.id] || 0,
    }));
    setTests(testsWithMeta);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadTests();
  }, [loadTests]);

  const openAdd = () => {
    setEditing(null);
    setForm({ title: '', subject: '', batch_id: '', test_date: new Date().toISOString().slice(0, 10), max_marks: '100' });
    setDialogOpen(true);
  };

  const openEdit = (t: Test) => {
    setEditing(t);
    setForm({
      title: t.title,
      subject: t.subject || '',
      batch_id: t.batch_id || '',
      test_date: t.test_date,
      max_marks: String(t.max_marks),
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.title.trim()) {
      toast.error('Title is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        subject: form.subject || null,
        batch_id: form.batch_id || null,
        test_date: form.test_date,
        max_marks: Number(form.max_marks) || 100,
      };
      if (editing) {
        const { error } = await supabase.from('tests').update(payload).eq('id', editing.id);
        if (error) throw error;
        toast.success('Test updated');
      } else {
        const { error } = await supabase.from('tests').insert(payload);
        if (error) throw error;
        toast.success('Test created');
      }
      setDialogOpen(false);
      loadTests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this test and all its marks?')) return;
    const { error } = await supabase.from('tests').delete().eq('id', id);
    if (error) toast.error('Failed to delete');
    else {
      toast.success('Test deleted');
      loadTests();
    }
  };

  const openMarks = async (t: Test) => {
    setSelectedTest(t);
    const { data } = await supabase.from('marks').select('student_id, marks_obtained').eq('test_id', t.id);
    const map: Record<string, string> = {};
    data?.forEach((m) => (map[m.student_id] = String(m.marks_obtained)));
    setMarks(map);
    setMarksDialogOpen(true);
  };

  const handleSaveMarks = async () => {
    if (!selectedTest) return;
    setSavingMarks(true);
    try {
      await supabase.from('marks').delete().eq('test_id', selectedTest.id);
      const rows = Object.entries(marks)
        .filter(([, v]) => v !== '')
        .map(([sid, v]) => ({
          test_id: selectedTest.id,
          student_id: sid,
          marks_obtained: Number(v),
        }));
      if (rows.length > 0) {
        const { error } = await supabase.from('marks').insert(rows);
        if (error) throw error;
      }
      toast.success(`Saved ${rows.length} marks`);
      setMarksDialogOpen(false);
      loadTests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save marks');
    } finally {
      setSavingMarks(false);
    }
  };

  const testStudents =
    selectedTest?.batch_id
      ? students.filter((s) => true) // simplified: show all
      : students;

  return (
    <div className="space-y-6 p-6 lg:p-8 animate-fade-in">
      <PageHeader
        title="Tests & Marks"
        description="Create tests and record student marks"
        action={
          <Button onClick={openAdd} className="gap-2">
            <Plus className="h-4 w-4" />
            New Test
          </Button>
        }
      />

      {loading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : tests.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-16">
          <ClipboardList className="h-10 w-10 text-muted-foreground/50" />
          <p className="mt-4 text-sm text-muted-foreground">No tests yet. Create your first test.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {tests.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-xl border p-4 transition-shadow hover:shadow-sm">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <ClipboardList className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-semibold">{t.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {t.subject || 'General'} · {t.batch_name} ·{' '}
                    {new Date(t.test_date).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })} ·{' '}
                    Max {t.max_marks}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">
                  <Trophy className="mr-1 h-3 w-3" />
                  {t.student_count} marked
                </Badge>
                <Button size="sm" variant="outline" onClick={() => openMarks(t)}>
                  Enter Marks
                </Button>
                <Button size="icon" variant="ghost" onClick={() => openEdit(t)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="ghost" onClick={() => handleDelete(t.id)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Test Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Test' : 'New Test'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-2">
              <Label>Title *</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Unit Test 1 - Algebra" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Subject</Label>
                <Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="e.g. Mathematics" />
              </div>
              <div className="space-y-2">
                <Label>Batch</Label>
                <Select value={form.batch_id} onValueChange={(v) => setForm({ ...form, batch_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="No specific batch" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No specific batch</SelectItem>
                    {batches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Date</Label>
                <input
                  type="date"
                  value={form.test_date}
                  onChange={(e) => setForm({ ...form, test_date: e.target.value })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
              <div className="space-y-2">
                <Label>Max Marks</Label>
                <Input type="number" value={form.max_marks} onChange={(e) => setForm({ ...form, max_marks: e.target.value })} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Update' : 'Create Test'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Marks Entry Dialog */}
      <Dialog open={marksDialogOpen} onOpenChange={setMarksDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto scrollbar-thin">
          <DialogHeader>
            <DialogTitle>Enter Marks — {selectedTest?.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <p className="text-sm text-muted-foreground">Max marks: {selectedTest?.max_marks}</p>
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead className="w-[140px]">Marks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {testStudents.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          value={marks[s.id] || ''}
                          onChange={(e) => setMarks({ ...marks, [s.id]: e.target.value })}
                          placeholder="0"
                          className="h-9"
                          max={selectedTest?.max_marks}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMarksDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveMarks} disabled={savingMarks} className="gap-2">
              <Save className="h-4 w-4" />
              {savingMarks ? 'Saving…' : 'Save Marks'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
