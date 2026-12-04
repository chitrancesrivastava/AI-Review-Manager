import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, CheckCircle2, Clock, Plus, Trash2, UserCheck, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { api } from '../lib/api';
import { validateTaskInput } from '../../shared/validation';
import { PriorityBadge } from '../components/Badges';
import type { TaskPriority, TaskStatus } from '../../shared/types';

export function ActionCenterPage() {
  const { data, selectedLocationId, addTaskInState, updateTaskInState, removeTaskInState, pushToast } =
    useWorkspace();
  const navigate = useNavigate();

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [suggestedSolution, setSuggestedSolution] = useState('');
  const [assignedDepartment, setAssignedDepartment] = useState('Kitchen & Service');
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [deadline, setDeadline] = useState(
    new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );

  const tasks = useMemo(() => {
    const all = data?.tasks || [];
    if (selectedLocationId === 'all') return all;
    return all.filter((t) => !t.locationId || t.locationId === selectedLocationId);
  }, [data?.tasks, selectedLocationId]);

  const columns: Array<{ status: TaskStatus; label: string; badgeClass: string }> = [
    { status: 'pending', label: 'Pending', badgeClass: 'bg-slate-100 text-slate-700' },
    { status: 'in_progress', label: 'In Progress', badgeClass: 'bg-[#E6F6F3] text-[#0D9488]' },
    { status: 'completed', label: 'Completed', badgeClass: 'bg-emerald-50 text-emerald-700' },
  ];

  const handleStatusChange = async (taskId: string, status: TaskStatus) => {
    try {
      const { task } = await api.updateTask(taskId, { status });
      updateTaskInState(task);
      pushToast({ type: 'success', title: `Task moved to ${status.replace('_', ' ')}` });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Could not update task',
      });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const checked = validateTaskInput({
      title,
      problemDescription,
      suggestedSolution,
      assignedDepartment,
      priority,
      deadline,
    });
    if (!checked.valid || !checked.data) {
      pushToast({
        type: 'error',
        title: 'Invalid Task Input',
        description: checked.error || 'Please review the task fields.',
      });
      return;
    }
    try {
      const { task } = await api.createTask(checked.data);
      addTaskInState(task);
      setShowCreate(false);
      setTitle('');
      setProblemDescription('');
      setSuggestedSolution('');
      pushToast({ type: 'success', title: 'Action task created' });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Creation failed',
        description: err instanceof Error ? err.message : 'Could not create task',
      });
    }
  };

  const handleDelete = async (taskId: string) => {
    try {
      await api.deleteTask(taskId);
      removeTaskInState(taskId);
      pushToast({ type: 'info', title: 'Task removed' });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Could not delete task',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="saas-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#111827]">
            Complaint-to-Action Execution Board
          </h2>
          <p className="text-xs text-[#6B7280]">
            Every operational complaint is assigned a department owner, solution, priority, and
            deadline.
          </p>
        </div>
        <button onClick={() => setShowCreate(true)} className="saas-btn-primary text-xs">
          <Plus size={14} />
          New Action Task
        </button>
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-lg saas-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111827]">Create Operational Task</h3>
              <button onClick={() => setShowCreate(false)} className="text-[#9CA3AF] hover:text-[#111827]">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">Task Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Fix weekend starter turnaround time"
                  className="w-full rounded-xl border border-[#EAECEF] px-3 py-2 text-sm focus:border-[#6338F6] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  Problem Description
                </label>
                <textarea
                  required
                  rows={2}
                  value={problemDescription}
                  onChange={(e) => setProblemDescription(e.target.value)}
                  className="w-full rounded-xl border border-[#EAECEF] px-3 py-2 text-sm focus:border-[#6338F6] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  Suggested Solution
                </label>
                <textarea
                  required
                  rows={2}
                  value={suggestedSolution}
                  onChange={(e) => setSuggestedSolution(e.target.value)}
                  className="w-full rounded-xl border border-[#EAECEF] px-3 py-2 text-sm focus:border-[#6338F6] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Department</label>
                  <input
                    value={assignedDepartment}
                    onChange={(e) => setAssignedDepartment(e.target.value)}
                    className="w-full rounded-xl border border-[#EAECEF] px-3 py-2 text-xs focus:border-[#6338F6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full rounded-xl border border-[#EAECEF] px-3 py-2 text-xs bg-white"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Deadline</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full rounded-xl border border-[#EAECEF] px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="saas-btn-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" className="saas-btn-primary text-xs">
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3-Column Kanban Board */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {columns.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.status);
          return (
            <div key={col.status} className="saas-card p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#F3F4F6]">
                <span className="text-sm font-bold text-[#111827]">{col.label}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${col.badgeClass}`}>
                  {colTasks.length}
                </span>
              </div>

              {colTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E5E7EB] p-6 text-center text-xs text-[#9CA3AF]">
                  No tasks in {col.label}
                </div>
              ) : (
                <div className="space-y-3">
                  {colTasks.map((task) => (
                    <div
                      key={task.id}
                      className="rounded-xl border border-[#DCECE8] bg-white p-3.5 space-y-2.5 hover:border-[#5EEAD4] transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <PriorityBadge priority={task.priority} />
                        <button
                          onClick={() => void handleDelete(task.id)}
                          className="text-[#9CA3AF] hover:text-rose-600"
                          title="Delete task"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <h3 className="text-sm font-semibold text-[#111827] leading-snug">
                        {task.title}
                      </h3>

                      <p className="text-xs text-[#4B5563] leading-relaxed">
                        {task.problemDescription}
                      </p>

                      <div className="rounded-lg bg-[#F3FAF8] border border-[#DCECE8] p-2.5 text-xs text-[#334155]">
                        <span className="font-semibold text-[#0D9488]">Solution: </span>
                        {task.suggestedSolution}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280] pt-1">
                        <span className="inline-flex items-center gap-1 font-medium text-[#374151]">
                          <UserCheck size={12} className="text-[#0D9488]" />
                          {task.assignedDepartment}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={12} />
                          Due {task.deadline}
                        </span>
                      </div>

                      {task.reviewId && (
                        <button
                          onClick={() => navigate(`/app/analysis/${task.reviewId}`)}
                          className="text-[11px] font-semibold text-[#0D9488] hover:underline"
                        >
                          View Source Review ({task.reviewerName || 'Customer'}) →
                        </button>
                      )}

                      <div className="flex items-center gap-1.5 pt-2 border-t border-[#F3F4F6]">
                        {task.status !== 'pending' && (
                          <button
                            onClick={() => void handleStatusChange(task.id, 'pending')}
                            className="flex-1 rounded-lg border border-[#EAECEF] py-1 text-[11px] font-medium text-[#4B5563] hover:bg-[#F9FAFB]"
                          >
                            Pending
                          </button>
                        )}
                        {task.status !== 'in_progress' && (
                          <button
                            onClick={() => void handleStatusChange(task.id, 'in_progress')}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#CCFBF1]"
                          >
                            <Clock size={11} /> In Progress
                          </button>
                        )}
                        {task.status !== 'completed' && (
                          <button
                            onClick={() => void handleStatusChange(task.id, 'completed')}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <CheckCircle2 size={11} /> Complete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
