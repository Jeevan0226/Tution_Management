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
import { Receipt, Plus, Wallet, TrendingUp, AlertCircle } from 'lucide-react';
import { StatCard } from '@/components/stat-card';
import type { Student, Fee, Payment } from '@/lib/types';

export default function FeesPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [fees, setFees] = useState<(Fee & { student_name: string; paid_amount: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [payDialogOpen, setPayDialogOpen] = useState(false);
  const [payingFee, setPayingFee] = useState<(Fee & { student_name: string; paid_amount: number }) | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payNote, setPayNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    student_id: '',
    month_date: new Date().toISOString().slice(0, 7) + '-01',
    amount: '',
  });

  const loadData = useCallback(async () => {
    const { data: studs } = await supabase.from('students').select('*').order('name');
    setStudents(studs || []);

    const { data: feeData } = await supabase
      .from('fees')
      .select('*, student_id')
      .order('month_date', { ascending: false });

    const { data: payments } = await supabase.from('payments').select('fee_id, amount');

    const payMap: Record<string, number> = {};
    payments?.forEach((p) => {
      payMap[p.fee_id] = (payMap[p.fee_id] || 0) + Number(p.amount);
    });

    const feesWithNames = (feeData || []).map((f) => ({
      ...f,
      student_name: studs?.find((s) => s.id === f.student_id)?.name || 'Unknown',
      paid_amount: payMap[f.id] || 0,
    }));
    setFees(feesWithNames);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalDue = fees.reduce((sum, f) => sum + (Number(f.amount) - f.paid_amount), 0);
  const totalCollected = fees.reduce((sum, f) => sum + f.paid_amount, 0);
  const pendingCount = fees.filter((f) => f.paid_amount < Number(f.amount)).length;

  const handleAddFee = async () => {
    if (!form.student_id || !form.amount) {
      toast.error('Select a student and enter an amount');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.from('fees').insert({
        student_id: form.student_id,
        month_date: form.month_date,
        amount: Number(form.amount),
        status: 'pending',
      });
      if (error) throw error;
      toast.success('Fee record added');
      setDialogOpen(false);
      setForm({ student_id: '', month_date: new Date().toISOString().slice(0, 7) + '-01', amount: '' });
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add fee');
    } finally {
      setSaving(false);
    }
  };

  const openPay = (fee: Fee & { student_name: string; paid_amount: number }) => {
    setPayingFee(fee);
    const remaining = Number(fee.amount) - fee.paid_amount;
    setPayAmount(String(remaining));
    setPayMethod('cash');
    setPayNote('');
    setPayDialogOpen(true);
  };

  const handlePayment = async () => {
    if (!payingFee || !payAmount) return;
    setSaving(true);
    try {
      const amt = Number(payAmount);
      const { error } = await supabase.from('payments').insert({
        fee_id: payingFee.id,
        amount: amt,
        method: payMethod,
        note: payNote,
      });
      if (error) throw error;

      const newPaid = payingFee.paid_amount + amt;
      const newStatus = newPaid >= Number(payingFee.amount) ? 'paid' : 'partial';
      await supabase.from('fees').update({ status: newStatus }).eq('id', payingFee.id);

      toast.success('Payment recorded');
      setPayDialogOpen(false);
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 p-6 lg:p-8 animate-fade-in">
      <PageHeader
        title="Fees"
        description="Track monthly fees, payments, and dues"
        action={
          <Button onClick={() => setDialogOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            Add Fee
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Collected" value={`₹${totalCollected.toLocaleString('en-IN')}`} icon={TrendingUp} accent="success" />
        <StatCard label="Pending Dues" value={`₹${totalDue.toLocaleString('en-IN')}`} icon={AlertCircle} accent="warning" />
        <StatCard label="Pending Records" value={pendingCount} icon={Wallet} accent="primary" />
      </div>

      {loading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : fees.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-16">
          <Receipt className="h-10 w-10 text-muted-foreground/50" />
          <p className="mt-4 text-sm text-muted-foreground">No fee records yet. Add a fee to start tracking.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Month</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[100px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {fees.map((f) => {
                const balance = Number(f.amount) - f.paid_amount;
                return (
                  <TableRow key={f.id}>
                    <TableCell className="font-medium">{f.student_name}</TableCell>
                    <TableCell>
                      {new Date(f.month_date).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                    </TableCell>
                    <TableCell>₹{Number(f.amount).toLocaleString('en-IN')}</TableCell>
                    <TableCell className="text-success">₹{f.paid_amount.toLocaleString('en-IN')}</TableCell>
                    <TableCell className={balance > 0 ? 'font-medium text-warning' : 'text-muted-foreground'}>
                      ₹{balance.toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={f.status === 'paid' ? 'default' : f.status === 'partial' ? 'secondary' : 'destructive'}
                        className={f.status === 'paid' ? 'bg-success text-success-foreground' : ''}
                      >
                        {f.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {balance > 0 && (
                        <Button size="sm" variant="outline" onClick={() => openPay(f)}>
                          <Receipt className="mr-1.5 h-3.5 w-3.5" />
                          Pay
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Add Fee Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Fee Record</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-2">
              <Label>Student</Label>
              <Select value={form.student_id} onValueChange={(v) => setForm({ ...form, student_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select student" />
                </SelectTrigger>
                <SelectContent>
                  {students.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Month</Label>
              <input
                type="month"
                value={form.month_date.slice(0, 7)}
                onChange={(e) => setForm({ ...form, month_date: e.target.value + '-01' })}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <div className="space-y-2">
              <Label>Amount (₹)</Label>
              <Input
                type="number"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="1500"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddFee} disabled={saving}>
              {saving ? 'Adding…' : 'Add Fee'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payment Dialog */}
      <Dialog open={payDialogOpen} onOpenChange={setPayDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
          </DialogHeader>
          {payingFee && (
            <div className="grid gap-4 py-2">
              <div className="rounded-lg bg-secondary p-3 text-sm">
                <p className="font-medium">{payingFee.student_name}</p>
                <p className="text-muted-foreground">
                  Fee: ₹{Number(payingFee.amount).toLocaleString('en-IN')} ·
                  Paid: ₹{payingFee.paid_amount.toLocaleString('en-IN')} ·
                  Balance: ₹{(Number(payingFee.amount) - payingFee.paid_amount).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="space-y-2">
                <Label>Payment Amount (₹)</Label>
                <Input
                  type="number"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Method</Label>
                <Select value={payMethod} onValueChange={setPayMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="upi">UPI</SelectItem>
                    <SelectItem value="bank">Bank Transfer</SelectItem>
                    <SelectItem value="cheque">Cheque</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Note (optional)</Label>
                <Input value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Receipt no, etc." />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handlePayment} disabled={saving}>
              {saving ? 'Saving…' : 'Record Payment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
