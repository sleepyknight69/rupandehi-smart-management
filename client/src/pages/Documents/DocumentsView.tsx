import React, { useState, useEffect } from 'react';
import {
  FolderArchive,
  Upload,
  Download,
  Printer,
  Trash2,
  FileText,
  FileCheck,
  Search,
  Plus,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Eye,
  X
} from 'lucide-react';
import { api } from '../../services/api';
import { showPopupAlert } from '../../services/alert';
import { useConfirm } from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../../components/Modal';
import { formatDateDisplay } from '../../services/dateUtils';
import { QuickJumpBar } from '../../components/QuickJumpBar';

interface BusinessDocument {
  id: number;
  title: string;
  category: string;
  document_number: string | null;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

const CATEGORIES = [
  { id: 'ALL', label: 'All Documents' },
  { id: 'REGISTRATION', label: 'PAN / VAT & Company Registration' },
  { id: 'TAX', label: 'Tax Clearance & Audit' },
  { id: 'BANK', label: 'Bank Cheques & Financial' },
  { id: 'LICENSE', label: 'Municipality / Trade Licenses' },
  { id: 'AGREEMENT', label: 'Publisher / Distributor Agreements' },
  { id: 'GENERAL', label: 'General & Others' }
];

export const DocumentsView: React.FC<{ onNavigate?: (nav: any) => void }> = ({ onNavigate }) => {
  const { activeFiscalYear, datePreference, settings } = useAuth();
  const { confirm } = useConfirm();

  const [documents, setDocuments] = useState<BusinessDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // Upload modal
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState('REGISTRATION');
  const [uploadDocNumber, setUploadDocNumber] = useState('');
  const [uploadNotes, setUploadNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileBase64, setFileBase64] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Preview / Print Modal
  const [previewDoc, setPreviewDoc] = useState<BusinessDocument | null>(null);

  const fetchDocuments = async () => {
    setLoading(true);
    try {
      let url = '/documents';
      if (selectedCategory !== 'ALL') {
        url += `?category=${selectedCategory}`;
      }
      const res = await api.get(url);
      if (res.success) {
        setDocuments(res.documents || []);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [selectedCategory]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      setModalError('File size exceeds 15 MB limit. Please select a smaller document.');
      return;
    }

    setSelectedFile(file);
    if (!uploadTitle.trim()) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ');
      setUploadTitle(cleanName);
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFileBase64(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (!uploadTitle.trim()) {
      setModalError('Please enter a document title.');
      return;
    }

    if (!fileBase64 || !selectedFile) {
      setModalError('Please select a document file to upload (PDF, PNG, JPG).');
      return;
    }

    setUploading(true);
    try {
      const payload = {
        title: uploadTitle.trim(),
        category: uploadCategory,
        document_number: uploadDocNumber.trim() || null,
        notes: uploadNotes.trim() || null,
        file_name: selectedFile.name,
        mime_type: selectedFile.type || 'application/pdf',
        file_data: fileBase64
      };

      const res = await api.post('/documents', payload);
      if (res.success) {
        setSuccessToast(`Document '${uploadTitle}' uploaded and saved successfully!`);
        setTimeout(() => setSuccessToast(null), 4000);
        setUploadModalOpen(false);
        setUploadTitle('');
        setUploadDocNumber('');
        setUploadNotes('');
        setSelectedFile(null);
        setFileBase64(null);
        fetchDocuments();
      } else {
        setModalError(res.error || 'Failed to upload document.');
      }
    } catch (err: any) {
      setModalError(err.message || 'Error uploading document.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number, title: string) => {
    const confirmed = await confirm({
      title: `Delete "${title}"?`,
      message: 'This document will be permanently removed from the business document vault.',
      confirmLabel: 'Delete document',
      tone: 'danger',
    });
    if (!confirmed) return;

    try {
      const res = await api.delete(`/documents/${id}`);
      if (res.success) {
        setSuccessToast('Document removed.');
        setTimeout(() => setSuccessToast(null), 3000);
        fetchDocuments();
      }
    } catch {
      showPopupAlert('Failed to delete the document. Please try again.', 'Delete Failed', 'error');
    }
  };

  const handlePrintDocument = (doc: BusinessDocument) => {
    const isImage = doc.mime_type?.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(doc.file_path);
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Please allow popups to print this document.');
      return;
    }

    const businessName = settings?.business_name || 'My Business';
    const businessPan = settings?.pan_number ? `PAN: ${settings.pan_number}` : '';

    if (isImage) {
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>${doc.title} - Print</title>
          <style>
            @page { size: A4 portrait; margin: 10mm; }
            body { font-family: sans-serif; margin: 0; padding: 15px; color: #1e293b; text-align: center; }
            .header { border-bottom: 2px solid #1e3a8a; padding-bottom: 8px; margin-bottom: 15px; text-align: left; }
            .header h2 { margin: 0; font-size: 16pt; color: #1e3a8a; }
            .header p { margin: 4px 0 0 0; font-size: 10pt; color: #64748b; }
            .doc-info { margin-bottom: 15px; font-size: 11pt; font-weight: bold; text-align: left; background: #f8fafc; padding: 8px 12px; border-radius: 4px; }
            .img-container { max-width: 100%; display: flex; justify-content: center; }
            img { max-width: 100%; max-height: 85vh; object-fit: contain; }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>${businessName}</h2>
            <p>${businessPan} • Verified Business Document Archive</p>
          </div>
          <div class="doc-info">
            Document: ${doc.title} ${doc.document_number ? `• No: ${doc.document_number}` : ''}
          </div>
          <div class="img-container">
            <img src="${doc.file_path}" onload="window.print();" />
          </div>
        </body>
        </html>
      `);
      printWindow.document.close();
    } else {
      // For PDFs, open the file directly in new tab with print instruction
      printWindow.location.href = doc.file_path;
    }
  };

  const filteredDocs = documents.filter((d) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      d.title.toLowerCase().includes(term) ||
      (d.document_number && d.document_number.toLowerCase().includes(term)) ||
      (d.notes && d.notes.toLowerCase().includes(term))
    );
  });

  const formatFileSize = (bytes: number): string => {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-4">
      {onNavigate && <QuickJumpBar currentNav="documents" onNavigate={onNavigate} />}

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <FolderArchive className="w-5 h-5 text-rsm-600" />
              <span>Business Documents & Legal Archive</span>
            </h2>
            <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-rsm-100 text-rsm-800 border border-rsm-300">
              One-Stop Vault
            </span>
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Safely store and instantly print official company registrations, PAN certificates, tax clearances, and bank records.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setModalError(null);
            setUploadModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 bg-rsm-700 hover:bg-rsm-800 text-white font-semibold text-sm rounded-md shadow-xs transition-colors cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          <span>Upload New Document</span>
        </button>
      </div>

      {successToast && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 rounded-md flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-medium">{successToast}</span>
        </div>
      )}

      {/* Category Pills & Search */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 pb-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-rsm-700 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search documents by title, PAN / registration number, or notes..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500"
          />
        </div>
      </div>

      {/* Document Grid / Table */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading business documents archive...</div>
        ) : filteredDocs.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <FileText className="w-12 h-12 text-slate-300 mx-auto" />
            <div className="text-base font-semibold text-slate-700">No documents found</div>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Upload your company PAN certificate, VAT registration, tax clearances, or bank cheques to print or view them at any time.
            </p>
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rsm-700 hover:bg-rsm-800 text-white text-xs font-bold rounded-md"
            >
              <Plus className="w-4 h-4" />
              <span>Upload First Document</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase text-xs tracking-wider">
                <tr>
                  <th className="px-4 py-3">Document Title & Details</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Document / PAN No.</th>
                  <th className="px-4 py-3">Uploaded Date</th>
                  <th className="px-4 py-3">Size & Format</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDocs.map((doc) => {
                  const isImage = doc.mime_type?.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(doc.file_path);
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded bg-rsm-50 text-rsm-700 shrink-0">
                            {isImage ? <FileCheck className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900 text-sm">{doc.title}</div>
                            {doc.notes && <div className="text-xs text-slate-500 mt-0.5">{doc.notes}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="px-2 py-0.5 rounded font-medium bg-slate-100 text-slate-800 border border-slate-200">
                          {doc.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                        {doc.document_number || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 font-mono">
                        {formatDateDisplay(doc.created_at.slice(0, 10), undefined, datePreference)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <span className="font-mono">{formatFileSize(doc.file_size)}</span>
                        <span className="ml-1.5 uppercase px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-bold">
                          {doc.mime_type?.includes('pdf') ? 'PDF' : 'IMAGE'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Print Document Button */}
                          <button
                            type="button"
                            onClick={() => handlePrintDocument(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-rsm-700 hover:bg-rsm-800 text-white rounded transition-colors shadow-2xs cursor-pointer"
                            title="Print this document immediately"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print</span>
                          </button>

                          {/* Download Button */}
                          <a
                            href={doc.file_path}
                            download={doc.file_name}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors border border-slate-300"
                            title="Download original file"
                          >
                            <Download className="w-3.5 h-3.5 text-slate-600" />
                            <span>Download</span>
                          </a>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id, doc.title)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                            title="Delete document"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upload Document Modal */}
      <Modal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        title="Upload Business Document"
        subtitle="Securely archive essential PAN, VAT, registration, tax, or bank documents"
        size="md"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4 text-sm">
          {modalError && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Document Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="e.g. VAT Registration Certificate, Ward License 2082"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Category <span className="text-red-500">*</span>
              </label>
              <select
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500 font-medium"
              >
                {CATEGORIES.filter((c) => c.id !== 'ALL').map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Document / PAN / Registration No.
              </label>
              <input
                type="text"
                value={uploadDocNumber}
                onChange={(e) => setUploadDocNumber(e.target.value)}
                placeholder="e.g. 302145890"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Select Document File (PDF, PNG, JPG) <span className="text-red-500">*</span>
            </label>
            <input
              type="file"
              required
              accept=".pdf,image/png,image/jpeg,image/jpg,image/webp"
              onChange={handleFileChange}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-slate-50 file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-rsm-600 file:text-white hover:file:bg-rsm-700 cursor-pointer"
            />
            {selectedFile && (
              <p className="mt-1 text-xs text-slate-500 font-mono">
                Selected: {selectedFile.name} ({formatFileSize(selectedFile.size)})
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Notes / Description</label>
            <textarea
              rows={2}
              value={uploadNotes}
              onChange={(e) => setUploadNotes(e.target.value)}
              placeholder="e.g. Renewed for FY 2082/83 at Local Municipal Ward"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setUploadModalOpen(false)}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="px-4 py-2 text-sm font-bold text-white bg-rsm-700 hover:bg-rsm-800 disabled:opacity-50 rounded-md transition-colors shadow-2xs"
            >
              {uploading ? 'Uploading...' : 'Save Document'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
