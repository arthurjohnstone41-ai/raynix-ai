import React, { useState } from 'react';
import { Plus, Trash2, Edit3, FileText, Upload, ShieldAlert } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type { KnowledgeItem, KnowledgeItemType } from '../types/raynix.ts';

interface KnowledgeBasePanelProps {
  businessId: string;
  knowledge: KnowledgeItem[];
}

const KB_TYPES: Array<{ value: KnowledgeItemType; label: string }> = [
  { value: 'service', label: 'Service & Price' },
  { value: 'faq', label: 'FAQ' },
  { value: 'policy', label: 'Booking / Cancellation Policy' },
  { value: 'product', label: 'Product' },
  { value: 'instruction', label: 'Written AI Instruction' },
  { value: 'document', label: 'Uploaded Document' },
];

export const KnowledgeBasePanel: React.FC<KnowledgeBasePanelProps> = ({
  businessId,
  knowledge,
}) => {
  const [filterType, setFilterType] = useState<'all' | KnowledgeItemType>('all');
  const [editingItem, setEditingItem] = useState<KnowledgeItem | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [type, setType] = useState<KnowledgeItemType>('service');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [price, setPrice] = useState('');
  const [durationMin, setDurationMin] = useState('45');
  const [fileName, setFileName] = useState('');

  const resetForm = () => {
    setEditingItem(null);
    setType('service');
    setTitle('');
    setContent('');
    setPrice('');
    setDurationMin('45');
    setFileName('');
    setShowForm(false);
  };

  const openEdit = (item: KnowledgeItem) => {
    setEditingItem(item);
    setType(item.type);
    setTitle(item.title);
    setContent(item.content);
    setPrice(item.price !== undefined ? String(item.price) : '');
    setDurationMin(item.durationMin !== undefined ? String(item.durationMin) : '45');
    setFileName(item.fileName || '');
    setShowForm(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setType('document');
    setTitle(file.name.replace(/\.[^/.]+$/, ''));
    setFileName(file.name);

    if (file.type === 'text/plain' || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
      const txt = await file.text();
      setContent(txt.slice(0, 3800));
    } else {
      // Extract readable ASCII snippets or store structured PDF document summary for grounding
      const buf = await file.arrayBuffer();
      const decoded = new TextDecoder('utf-8', { fatal: false }).decode(buf);
      const printable = decoded.replace(/[^\x20-\x7E\n]/g, ' ').replace(/\s+/g, ' ').trim();
      setContent(
        printable.length > 80
          ? `Document (${file.name}, ${Math.round(file.size / 1024)} KB) summary: ${printable.slice(0, 1200)}`
          : `Uploaded PDF document "${file.name}" (${Math.round(file.size / 1024)} KB). Add key text highlights here so the AI receptionist can quote them accurately.`
      );
    }
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      businessId,
      type,
      title: title.trim(),
      content: content.trim(),
      updatedAt: serverTimestamp(),
    };
    if (type === 'service' || type === 'product') {
      if (price !== '') payload.price = Number(price);
      if (type === 'service' && durationMin !== '') {
        payload.durationMin = Number(durationMin);
      }
    }
    if (fileName) payload.fileName = fileName;

    try {
      if (editingItem) {
        const path = `businesses/${businessId}/knowledge/${editingItem.id}`;
        await updateDoc(doc(db, path), payload);
      } else {
        const path = `businesses/${businessId}/knowledge`;
        await addDoc(collection(db, path), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      resetForm();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}/knowledge`);
    }
  };

  const handleDelete = async (id: string) => {
    const path = `businesses/${businessId}/knowledge/${id}`;
    try {
      await deleteDoc(doc(db, path));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const filtered = knowledge.filter(
    (k) => filterType === 'all' || k.type === filterType
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            AI Knowledge Base
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Approved facts only. Raynix AI never invents prices or policies outside this list.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <Upload className="w-3.5 h-3.5" />
            Upload PDF / Doc
            <input
              type="file"
              accept=".pdf,.txt,.md,.doc,.docx"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-700"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Entry
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
        <ShieldAlert className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
        <span>
          When a caller asks something not listed here, the AI receptionist politely offers to connect them to an employee instead of guessing.
        </span>
      </div>

      {/* Type Filter */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 overflow-x-auto">
        <button
          type="button"
          onClick={() => setFilterType('all')}
          className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg whitespace-nowrap ${
            filterType === 'all'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          All ({knowledge.length})
        </button>
        {KB_TYPES.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setFilterType(t.value)}
            className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg whitespace-nowrap ${
              filterType === t.value
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#0E1528] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Entry Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as KnowledgeItemType)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              >
                {KB_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Title / Service Name
              </label>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Deep Tissue Massage"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {(type === 'service' || type === 'product') && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Price ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="95"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
              {type === 'service' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Duration (minutes)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={durationMin}
                    onChange={(e) => setDurationMin(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Details / Approved Answer
            </label>
            <textarea
              required
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write clear, accurate information for the AI receptionist..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-violet-600 text-xs font-semibold text-white hover:bg-violet-700"
            >
              {editingItem ? 'Update Entry' : 'Save to Knowledge Base'}
            </button>
          </div>
        </form>
      )}

      {/* List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No knowledge base items in this category yet.
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className="p-4 flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="uppercase font-semibold text-violet-600 dark:text-violet-400">
                    {item.type}
                  </span>
                  {item.price !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                        ${item.price}
                      </span>
                    </>
                  )}
                  {item.durationMin !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.durationMin} min</span>
                    </>
                  )}
                  {item.fileName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <FileText className="w-3 h-3" />
                        {item.fileName}
                      </span>
                    </>
                  )}
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.content}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  aria-label="Edit entry"
                  className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  aria-label="Delete entry"
                  className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
