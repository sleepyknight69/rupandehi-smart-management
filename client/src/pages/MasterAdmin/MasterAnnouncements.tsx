import React, { useState, useEffect } from 'react';
import {
  Megaphone,
  Plus,
  Edit,
  Trash2,
  Eye,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ArrowUpRight,
  Filter,
  Calendar,
  X
} from 'lucide-react';
import { api } from '../../services/api';
import { PlatformAnnouncement, Business } from '../../types';
import { Modal } from '../../components/Modal';

export const MasterAnnouncements: React.FC = () => {
  const [announcements, setAnnouncements] = useState<PlatformAnnouncement[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);

  // Form Modal
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [type, setType] = useState<'PRODUCT_UPDATE' | 'IMPORTANT_NOTICE' | 'ADVERTISEMENT'>('PRODUCT_UPDATE');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [actionLabel, setActionLabel] = useState('');
  const [actionUrl, setActionUrl] = useState('');
  const [targetType, setTargetType] = useState<'ALL' | 'SPECIFIC_BUSINESSES' | 'BUSINESS_TYPE'>('ALL');
  const [targetPayloadInput, setTargetPayloadInput] = useState('');
  const [priority, setPriority] = useState<'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED' | 'ARCHIVED'>('PUBLISHED');
  const [displayFrequency, setDisplayFrequency] = useState<'ONCE_PER_USER' | 'ONCE_PER_DAY' | 'ONCE_PER_VERSION'>('ONCE_PER_USER');
  const [dismissible, setDismissible] = useState(true);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const fetchAnnouncements = async () => {
    setLoading(true);
    try {
      const res = await api.get('/master/announcements');
      if (res.success) {
        setAnnouncements(res.announcements || []);
      }
      const bRes = await api.get('/master/businesses?limit=100');
      if (bRes.success) {
        setBusinesses(bRes.businesses || []);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setType('PRODUCT_UPDATE');
    setTitle('');
    setContent('');
    setImageUrl('');
    setActionLabel('');
    setActionUrl('');
    setTargetType('ALL');
    setTargetPayloadInput('');
    setPriority('NORMAL');
    setStatus('PUBLISHED');
    setDisplayFrequency('ONCE_PER_USER');
    setDismissible(true);
    setStartTime(new Date().toISOString().slice(0, 16));
    setEndTime('');
    setShowPreview(false);
    setShowModal(true);
  };

  const openEditModal = (ann: PlatformAnnouncement) => {
    setEditingId(ann.id);
    setType(ann.type);
    setTitle(ann.title);
    setContent(ann.content);
    setImageUrl(ann.image_url || '');
    setActionLabel(ann.action_label || '');
    setActionUrl(ann.action_url || '');
    setTargetType(ann.target_type);
    setTargetPayloadInput(ann.target_payload ? JSON.stringify(JSON.parse(ann.target_payload)) : '');
    setPriority(ann.priority);
    setStatus(ann.status);
    setDisplayFrequency(ann.display_frequency);
    setDismissible(Boolean(ann.dismissible));
    setStartTime(ann.start_time ? ann.start_time.slice(0, 16) : '');
    setEndTime(ann.end_time ? ann.end_time.slice(0, 16) : '');
    setShowPreview(false);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    setSaving(true);
    try {
      let targetPayload = null;
      if (targetType !== 'ALL' && targetPayloadInput.trim()) {
        try {
          targetPayload = JSON.parse(targetPayloadInput.trim());
        } catch {
          // If plain comma string, parse to array
          targetPayload = targetPayloadInput.split(',').map(s => s.trim()).filter(Boolean);
        }
      }

      const body = {
        type,
        title: title.trim(),
        content: content.trim(),
        imageUrl: imageUrl.trim() || null,
        actionLabel: actionLabel.trim() || null,
        actionUrl: actionUrl.trim() || null,
        targetType,
        targetPayload,
        priority,
        status,
        displayFrequency,
        dismissible,
        startTime: startTime ? new Date(startTime).toISOString() : new Date().toISOString(),
        endTime: endTime ? new Date(endTime).toISOString() : null
      };

      if (editingId) {
        await api.put(`/master/announcements/${editingId}`, body);
      } else {
        await api.post('/master/announcements', body);
      }

      setShowModal(false);
      await fetchAnnouncements();
    } catch (err: any) {
      alert(err.message || 'Failed to save announcement');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (ann: PlatformAnnouncement) => {
    const newStatus = ann.status === 'PUBLISHED' ? 'ARCHIVED' : 'PUBLISHED';
    try {
      await api.put(`/master/announcements/${ann.id}`, { status: newStatus });
      await fetchAnnouncements();
    } catch (err: any) {
      alert(err.message || 'Failed to update status');
    }
  };

  const getTypeStyle = (t: string) => {
    switch (t) {
      case 'PRODUCT_UPDATE':
        return { badge: 'bg-blue-100 text-blue-800 border-blue-200', label: 'Product Update' };
      case 'IMPORTANT_NOTICE':
        return { badge: 'bg-amber-100 text-amber-800 border-amber-200', label: 'Important Notice' };
      case 'ADVERTISEMENT':
      default:
        return { badge: 'bg-emerald-100 text-emerald-800 border-emerald-200', label: 'Advertisement' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900">Platform Updates, Notices & Advertisements</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Broadcast product releases, maintenance windows, and commercial banners with audience targeting.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-md shadow-xs transition-colors self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Create Announcement</span>
        </button>
      </div>

      {/* Announcements Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            All Broadcasts ({announcements.length})
          </h4>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Title & Details</th>
                <th className="py-3 px-4">Audience Target</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Frequency</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading announcements...
                  </td>
                </tr>
              ) : announcements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No announcements created yet.
                  </td>
                </tr>
              ) : (
                announcements.map((ann) => {
                  const style = getTypeStyle(ann.type);
                  return (
                    <tr key={ann.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${style.badge}`}>
                          {style.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-[280px]">
                        <div className="font-bold text-slate-900 truncate">{ann.title}</div>
                        <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{ann.content}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                        {ann.target_type}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">
                        {ann.priority}
                      </td>
                      <td className="py-3 px-4 text-slate-500 text-[11px]">
                        {ann.display_frequency.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ann.status === 'PUBLISHED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}>
                          {ann.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(ann)}
                            className="px-2 py-1 text-slate-600 hover:text-blue-700 border border-slate-200 rounded bg-white hover:bg-slate-50 transition-colors"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(ann)}
                            className="px-2 py-1 text-xs font-semibold border border-slate-200 rounded bg-white hover:bg-slate-50 text-slate-700 transition-colors"
                          >
                            {ann.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingId ? 'Edit Platform Announcement' : 'Create New Broadcast Announcement'}
      >
        <form onSubmit={handleSave} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Preview Toggle */}
          <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded border border-slate-200">
            <span className="text-xs font-semibold text-slate-700">Client Portal Banner Preview:</span>
            <button
              type="button"
              onClick={() => setShowPreview(!showPreview)}
              className="px-2.5 py-1 text-xs font-semibold bg-white border border-slate-300 rounded text-slate-700 hover:bg-slate-100 flex items-center gap-1"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showPreview ? 'Hide Preview' : 'Show Preview'}</span>
            </button>
          </div>

          {showPreview && (
            <div className={`p-4 rounded-lg border text-xs space-y-1 ${
              type === 'PRODUCT_UPDATE'
                ? 'bg-blue-50 border-blue-200 text-blue-900'
                : type === 'IMPORTANT_NOTICE'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-emerald-50 border-emerald-200 text-emerald-950'
            }`}>
              <div className="font-bold text-sm">{title || 'Sample Title'}</div>
              <p className="text-xs leading-relaxed">{content || 'Sample announcement message content will appear here.'}</p>
              {actionLabel && (
                <div className="pt-2">
                  <span className="inline-block px-3 py-1 bg-slate-900 text-white rounded font-bold text-[11px]">
                    {actionLabel}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Content Type *
              </label>
              <select
                value={type}
                onChange={(e: any) => setType(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded p-2 bg-white"
              >
                <option value="PRODUCT_UPDATE">Product Update</option>
                <option value="IMPORTANT_NOTICE">Important Notice</option>
                <option value="ADVERTISEMENT">Advertisement / Banner</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e: any) => setPriority(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded p-2 bg-white"
              >
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Major Update: New Fast Checkout Module"
              className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Announcement Message Body *
            </label>
            <textarea
              required
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Provide clean, sanitized message text explaining the update or notice..."
              className="w-full text-xs border border-slate-300 rounded p-2.5 resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Action Button Label (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. View Documentation"
                value={actionLabel}
                onChange={(e) => setActionLabel(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Action URL (Optional)
              </label>
              <input
                type="url"
                placeholder="https://..."
                value={actionUrl}
                onChange={(e) => setActionUrl(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Audience *
              </label>
              <select
                value={targetType}
                onChange={(e: any) => setTargetType(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded p-2 bg-white"
              >
                <option value="ALL">All Businesses</option>
                <option value="BUSINESS_TYPE">By Business Type</option>
                <option value="SPECIFIC_BUSINESSES">Selected Businesses</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Display Frequency *
              </label>
              <select
                value={displayFrequency}
                onChange={(e: any) => setDisplayFrequency(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded p-2 bg-white"
              >
                <option value="ONCE_PER_USER">Once Per User</option>
                <option value="ONCE_PER_DAY">Once Per Day</option>
                <option value="ONCE_PER_VERSION">Once Per Content Version</option>
              </select>
            </div>
          </div>

          {targetType !== 'ALL' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Identifier(s) (comma-separated or JSON array)
              </label>
              <input
                type="text"
                placeholder={targetType === 'BUSINESS_TYPE' ? 'Wholesale Books & Stationery, General Trading' : 'BIZ-0001, BIZ-0002'}
                value={targetPayloadInput}
                onChange={(e) => setTargetPayloadInput(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded px-2.5 py-2 font-mono"
              />
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="chkDismissible"
              checked={dismissible}
              onChange={(e) => setDismissible(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="chkDismissible" className="text-xs text-slate-700 font-medium">
              Allow business users to dismiss this announcement
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="px-3 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Publish Announcement'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
