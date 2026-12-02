import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ActivityShell from '../../activities/components/ActivityShell';
import { getActivity } from '../../activities/api';
import { searchRepository } from '../../repository/api';
import ReferenceConfirmModal from '../components/ReferenceConfirmModal';
import { downloadEvidenceFile, openEvidencePreview } from '../../../shared/utils/evidenceFiles';
import { ACCREDITATION_AREAS, DEPARTMENTS, formatAccreditationArea, formatDepartment, formatOffice } from '../../activities/constants';
import EvidencePreview from '../../../shared/components/EvidencePreview';
import Alert from '../../../shared/components/Alert';
import '../SharedEvidence.css';
import { ArrowRight } from 'lucide-react';
import Icon from '../../../shared/components/Icon';

const FILE_TYPES = ['PDF', 'DOCX', 'XLSX', 'JPG', 'PNG'];

function formatFileSize(size) {
  if (!size) return '-';
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function ReferenceEvidencePage() {
  const { activityId } = useParams();
  const navigate = useNavigate();

  const [activity, setActivity] = useState(null);
  const [activityError, setActivityError] = useState('');

  const [results, setResults] = useState([]);
  const [totalElements, setTotalElements] = useState(0);
  const [currentPage, setCurrentPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [referenceSuccess, setReferenceSuccess] = useState('');

  const [keyword, setKeyword] = useState('');
  const [area, setArea] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [activeFileTypes, setActiveFileTypes] = useState([]);

  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    getActivity(activityId)
      .then(({ data }) => setActivity(data))
      .catch(() => setActivityError('Activity not found.'));
  }, [activityId]);

  // Uses the institution-wide Repository search (not the department-scoped,
  // already-referenced-only Shared Evidence search) - the point of this page is
  // to find and reuse ANY existing evidence, from any office or department,
  // including evidence that has never been referenced before.
  const runSearch = useCallback(async (page = 0) => {
    setLoading(true);
    setSearchError('');
    try {
      const params = { page, size: 10 };
      if (keyword) params.keyword = keyword;
      if (area) params.areas = area;
      if (department) params.department = department;
      if (academicYear) params.academicYear = academicYear;
      if (activeFileTypes.length > 0) params.fileTypes = activeFileTypes.join(',');

      const { data } = await searchRepository(params);
      setResults(data.content);
      setTotalElements(data.totalElements);
      setTotalPages(data.totalPages);
      setCurrentPage(data.number);
    } catch {
      setSearchError('Failed to search evidence.');
    } finally {
      setLoading(false);
    }
  }, [keyword, area, department, academicYear, activeFileTypes]);

  useEffect(() => {
    runSearch(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    runSearch(0);
  };

  const toggleFileType = (ft) => {
    setActiveFileTypes((prev) =>
      prev.includes(ft) ? prev.filter((t) => t !== ft) : [...prev, ft]
    );
  };

  const handleRowClick = (item) => {
    setPreview(item);
    setSelected(item);
  };

  const handleCheckbox = (e, item) => {
    e.stopPropagation();
    setSelected((prev) => (prev?.id === item.id ? null : item));
  };

  const handleReference = () => {
    if (!selected) return;
    setConfirmOpen(true);
  };

  const handleSuccess = (referencedEvidence) => {
    setReferenceSuccess(`"${referencedEvidence?.originalFileName}" was successfully referenced to this activity.`);
    // It's now referenced to this activity - drop it from the results instead
    // of re-fetching, since re-referencing the same file here would just fail.
    setResults((prev) => prev.filter((item) => item.id !== referencedEvidence?.id));
    setTotalElements((prev) => Math.max(0, prev - 1));
    setSelected(null);
    setPreview(null);
  };

  return (
    <ActivityShell>
      <p className="am-breadcrumb">
        Workspace / <Link to="/activities" className="am-breadcrumb-link">Activities</Link>
        {activity && <> / <Link to={`/activities/${activityId}`} className="am-breadcrumb-link">{activity.activityName}</Link></>}
        {' / Reference Evidence'}
      </p>

      <div className="am-page-header">
        <h1 className="am-page-title">Reference Evidence</h1>
        <div className="am-page-actions">
          <button
            className="am-btn-primary"
            type="button"
            onClick={handleReference}
            disabled={!selected}
          >
            Reference Selected <Icon as={ArrowRight} />
          </button>
          <button className="am-btn-secondary" type="button" onClick={() => navigate(-1)}>
            Cancel
          </button>
        </div>
      </div>

      <Alert type="success" message={referenceSuccess} onDismiss={() => setReferenceSuccess('')} />
      <Alert type="error" message={activityError} onDismiss={() => setActivityError('')} />
      <Alert type="error" message={searchError} onDismiss={() => setSearchError('')} />

      <div className="se-layout">
        {/* Left: filters + target activity */}
        <form className="se-filter-panel" onSubmit={handleSearch}>
          <div className="se-filter-group">
            <span className="se-filter-label">Keyword</span>
            <input
              className="am-input"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="File name, activity, tags…"
            />
          </div>

          <div className="se-filter-group">
            <span className="se-filter-label">Area</span>
            <select className="am-select" value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="">All areas</option>
              {ACCREDITATION_AREAS.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>
          </div>

          <div className="se-filter-group">
            <span className="se-filter-label">Office / Department</span>
            <select className="am-select" value={department} onChange={(e) => setDepartment(e.target.value)}>
              <option value="">All</option>
              {DEPARTMENTS.map((d) => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
          </div>

          <div className="se-filter-group">
            <span className="se-filter-label">Academic Year</span>
            <input
              className="am-input"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              placeholder="e.g. 2025-2026"
            />
          </div>

          <div className="se-filter-group">
            <span className="se-filter-label">File Type</span>
            <div className="se-file-type-row">
              {FILE_TYPES.map((ft) => (
                <button
                  key={ft}
                  type="button"
                  className={`se-file-type-btn ${activeFileTypes.includes(ft) ? 'active' : ''}`}
                  onClick={() => toggleFileType(ft)}
                >
                  {ft}
                </button>
              ))}
            </div>
          </div>

          <button className="am-btn-primary" type="submit" disabled={loading}>
            {loading ? 'Searching…' : 'Search'}
          </button>

          {activity && (
            <div>
              <p className="am-section-label" style={{ marginBottom: '0.5rem' }}>Target Activity</p>
              <div className="se-target-panel">
                <div className="se-target-row">
                  <span className="se-target-key">Title</span>
                  <span className="se-target-val">{activity.activityName}</span>
                </div>
                <div className="se-target-row">
                  <span className="se-target-key">Area</span>
                  <span className="se-target-val">{formatAccreditationArea(activity.accreditationArea)}</span>
                </div>
                <div className="se-target-row">
                  <span className="se-target-key">Owner</span>
                  <span className="se-target-val">{activity.department ? formatDepartment(activity.department) : activity.office ? formatOffice(activity.office) : '-'}</span>
                </div>
              </div>
            </div>
          )}
        </form>

        {/* Right: results + preview */}
        <div className="se-results-panel">
          <div className="se-results-header">
            <p className="am-section-label">
              Repository Results{' '}
              {totalElements > 0 && (
                <span className="se-results-count">
                  {totalElements} total
                  {selected ? ' · 1 selected' : ''}
                </span>
              )}
            </p>
          </div>

          <table className="se-table">
            <thead>
              <tr>
                <th className="se-th se-th-check"></th>
                <th className="se-th">File</th>
                <th className="se-th">Office</th>
                <th className="se-th">Area</th>
                <th className="se-th">AY</th>
                <th className="se-th">Uploaded</th>
                <th className="se-th">Refs</th>
              </tr>
            </thead>
            <tbody>
              {!loading && results.length === 0 && (
                <tr>
                  <td className="am-empty" colSpan={7}>
                    No results — try adjusting your filters or{' '}
                    <Link to={`/activities/${activityId}`}>upload new evidence</Link>.
                  </td>
                </tr>
              )}
              {loading && (
                <tr><td className="am-empty" colSpan={7}>Searching…</td></tr>
              )}
              {results.map((item) => (
                <tr
                  key={item.id}
                  style={{ cursor: 'pointer', background: selected?.id === item.id ? 'var(--color-callout)' : undefined }}
                  onClick={() => handleRowClick(item)}
                >
                  <td className="se-td" style={{ textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={selected?.id === item.id}
                      onChange={(e) => handleCheckbox(e, item)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </td>
                  <td className="se-td">
                    <div className="se-td-file">
                      <span className="se-file-icon">{item.fileType}</span>
                      <span className="se-file-name">{item.originalFileName}</span>
                    </div>
                  </td>
                  <td className="se-td">{item.office ? formatOffice(item.office) : item.department ? formatDepartment(item.department) : '-'}</td>
                  <td className="se-td">
                    <span className="am-type-badge">{formatAccreditationArea(item.accreditationArea)}</span>
                  </td>
                  <td className="se-td">{item.academicYear || '-'}</td>
                  <td className="se-td">{formatDate(item.uploadedAt)}</td>
                  <td className="se-td">
                    <span className="se-refs-count">{item.referenceCount}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {totalPages > 1 && (
            <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
              <button
                className="am-btn-secondary"
                type="button"
                onClick={() => runSearch(currentPage - 1)}
                disabled={currentPage === 0 || loading}
              >
                Prev
              </button>
              <span style={{ padding: '0.4rem 0.6rem', fontSize: '0.8125rem', color: 'var(--color-muted)' }}>
                {currentPage + 1} / {totalPages}
              </span>
              <button
                className="am-btn-secondary"
                type="button"
                onClick={() => runSearch(currentPage + 1)}
                disabled={currentPage >= totalPages - 1 || loading}
              >
                Next
              </button>
            </div>
          )}

          {/* Preview + metadata when a row is selected */}
          {preview && (
            <div className="se-preview-row">
              <div>
                <p className="am-section-label" style={{ marginBottom: '0.5rem' }}>Preview</p>
                <div className="se-preview-box">
                  <EvidencePreview
                    fileType={preview.fileType}
                    linkUrl={preview.linkUrl}
                    evidenceId={preview.id}
                    fileName={preview.originalFileName}
                    iconSize={22}
                  />
                </div>
                <div style={{ fontSize: '0.8125rem', color: 'var(--color-muted)', marginTop: '0.4rem' }}>
                  {preview.originalFileName} · {formatFileSize(preview.fileSize)}
                </div>
                <div className="se-preview-actions">
                  <button
                    type="button"
                    className="am-btn-secondary"
                    onClick={() => openEvidencePreview(preview.id).catch((err) => setSearchError(err.message))}
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    className="am-btn-secondary"
                    onClick={() =>
                      downloadEvidenceFile(preview.id, preview.originalFileName).catch((err) => setSearchError(err.message))
                    }
                  >
                    Download
                  </button>
                </div>
              </div>
              <div>
                <p className="am-section-label" style={{ marginBottom: '0.5rem' }}>Metadata</p>
                <div className="se-meta-list">
                  <div className="se-meta-row">
                    <span className="se-meta-key">Evidence</span>
                    <span className="se-meta-val">{preview.evidenceType ?? '-'}</span>
                  </div>
                  <div className="se-meta-row">
                    <span className="se-meta-key">Area</span>
                    <span className="se-meta-val">{formatAccreditationArea(preview.accreditationArea)}</span>
                  </div>
                  <div className="se-meta-row">
                    <span className="se-meta-key">AY</span>
                    <span className="se-meta-val">{preview.academicYear || '-'}</span>
                  </div>
                  <div className="se-meta-row">
                    <span className="se-meta-key">Updated</span>
                    <span className="se-meta-val">{formatDate(preview.uploadedAt)}</span>
                  </div>
                  <div className="se-meta-row">
                    <span className="se-meta-key">Refs</span>
                    <span className="se-meta-val">{preview.referenceCount} activities</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {activity && selected && (
        <ReferenceConfirmModal
          evidence={selected}
          activity={activity}
          isOpen={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          onSuccess={handleSuccess}
        />
      )}
    </ActivityShell>
  );
}
