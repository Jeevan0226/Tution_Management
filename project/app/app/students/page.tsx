'use client';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { UserPlus, Search, Pencil, Trash2, Users, Mail, Phone, MapPin } from 'lucide-react';
import type { Student, Batch } from '@/lib/types';

const emptyForm = {
  name: '',
  roll_no: '',
  grade: '',
  phone: '',
  parent_name: '',
  parent_phone: '',
  parent_email: '',
  address: '',
  notes: '',
};

export default function StudentsPage() {
  const [students, setStudents] = useState<(Student & { batches?: Batch[] })[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [selectedBatches, setSelectedBatches] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    const { data: studs } = await supabase
      .from('students')
      .select('*')
      .order('name', { ascending: true });
    const { data: bat } = await supabase.from('batches').select('*').order('name');
    setBatches(bat || []);

    const { data: enrollments } = await supabase
      .from('student_enrollments')
      .select('student_id, batch_id');

    const enrMap: Record<string, string[]> = {};
    enrollments?.forEach((e) => {
      if (!enrMap[e.student_id]) enrMap[e.student_id] = [];
      enrMap[e.student_id].push(e.batch_id);
    });

    const studentsWithBatches = (studs || []).map((s) => ({
      ...s,
      batches: (enrMap[s.id] || []).map((bid) => bat?.find((b) => b.id === bid)).filter(Boolean) as Batch[],
    }));
    setStudents(studentsWithBatches);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setSelectedBatches([]);
    setDialogOpen(true);
  };

  const openEdit = (s: Student & { batches?: Batch[] }) => {
    setEditing(s);
    setForm({
      name: s.name,
      roll_no: s.roll_no || '',
      grade: s.grade || '',
      phone: s.phone || '',
      parent_name: s.parent_name || '',
      parent_phone: s.parent_phone || '',
      parent_email: s.parent_email || '',
      address: s.address || '',
      notes: s.notes || '',
    });
    setSelectedBatches(s.batches?.map((b) => b.id) || []);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error('Name is required');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const { error } = await supabase.from('students').update(form).eq('id', editing.id);
        if (error) throw error;
        await supabase.from('student_enrollments').delete().eq('student_id', editing.id);
        if (selectedBatches.length > 0) {
          await supabase
            .from('student_enrollments')
            .insert(selectedBatches.map((bid) => ({ student_id: editing.id, batch_id: bid })));
        }
        toast.success('Student updated');
      } else {
        const { data, error } = await supabase.from('students').insert(form).select('id').single();
        if (error) throw error;
        if (selectedBatches.length > 0) {
          await supabase
            .from('student_enrollments')
            .insert(selectedBatches.map((bid) => ({ student_id: data.id, batch_id: bid })));
        }
        toast.success('Student added');
      }
      setDialogOpen(false);
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this student? This also removes their attendance, fees, and marks.')) return;
    const { error } = await supabase.from('students').delete().eq('id', id);
    if (error) {
      toast.error('Failed to delete');
    } else {
      toast.success('Student deleted');
      loadData();
    }
  };

  const filtered = students.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      (s.parent_name || '').toLowerCase().includes(search.toLowerCase()) ||
      (s.grade || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 p-6 lg:p-8 animate-fade-in">
      <PageHeader
        title="Students"
        description={`${students.length} student${students.length !== 1 ? 's' : ''} enrolled`}
        action={
          <Button onClick={openAdd} className="gap-2">
            <UserPlus className="h-4 w-4" />
            Add Student
          </Button>
        }
      />

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search by name, grade, or parent…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {loading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-16">
          <Users className="h-10 w-10 text-muted-foreground/50" />
          <p className="mt-4 text-sm text-muted-foreground">
            {students.length === 0 ? 'No students yet. Add your first student to get started.' : 'No students match your search.'}
          </p>
          {students.length === 0 && (
            <Button onClick={openAdd} className="mt-4 gap-2">
              <UserPlus className="h-4 w-4" />
              Add Student
            </Button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Grade</TableHead>
                <TableHead>Parent</TableHead>
                <TableHead>Batches</TableHead>
                <TableHead className="w-[80px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="font-medium">{s.name}</div>
                    {s.roll_no && <div className="text-xs text-muted-foreground">Roll #{s.roll_no}</div>}
                  </TableCell>
                  <TableCell>{s.grade || '—'}</TableCell>
                  <TableCell>
                    <div className="text-sm">{s.parent_name || '—'}</div>
                    {s.parent_phone && <div className="text-xs text-muted-foreground">{s.parent_phone}</div>}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {s.batches && s.batches.length > 0 ? (
                        s.batches.map((b) => (
                          <Badge key={b.id} variant="secondary" className="text-xs">
                            {b.name}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">No batch</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(s)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(s.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto scrollbar-thin">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Student' : 'Add Student'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Name *</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Roll No</Label>
                <Input value={form.roll_no} onChange={(e) => setForm({ ...form, roll_no: e.target.value })} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Grade</Label>
                <Input value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} placeholder="e.g. Class 10" />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
            </div>
            <div className="border-t pt-4">
              <p className="mb-3 text-sm font-medium">Parent Details</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Parent Name</Label>
                  <Input value={form.parent_name} onChange={(e) => setForm({ ...form, parent_name: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Parent Phone</Label>
                  <Input value={form.parent_phone} onChange={(e) => setForm({ ...form, parent_phone: e.target.value })} />
                </div>
              </div>
              <div className="mt-4 space-y-2">
                <Label>Parent Email</Label>
                <Input type="email" value={form.parent_email} onChange={(e) => setForm({ ...form, parent_email: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Address</Label>
              <Textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} rows={2} />
            </div>
            <div className="space-y-2">
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} />
            </div>
            {batches.length > 0 && (
              <div className="space-y-2">
                <Label>Batches</Label>
                <div className="flex flex-wrap gap-2">
                  {batches.map((b) => {
                    const sel = selectedBatches.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() =>
                          setSelectedBatches(
                            sel ? selectedBatches.filter((id) => id !== b.id) : [...selectedBatches, b.id]
                          )
                        }
                        className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                          sel ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-secondary'
                        }`}
                      >
                        {b.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Update' : 'Add Student'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
