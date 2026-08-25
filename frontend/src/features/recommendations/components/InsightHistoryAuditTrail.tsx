import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  History, 
  Loader2, 
  Clock, 
  XCircle, 
  CircleDot, 
  ThumbsUp, 
  ThumbsDown, 
  ArrowRight, 
  Calendar, 
  Moon, 
  ShieldAlert, 
  Activity, 
  Pill, 
  BookOpen,
  Award,
  ArrowUpRight
} from 'lucide-react';
import type { RecommendationOut, RecommendationStatsOut } from '../api';
import { recommendationsApi } from '../api';
import { Pagination } from '../../../components/ui/Pagination';

interface InsightHistoryAuditTrailProps {
  stats?: RecommendationStatsOut;
  itemsPerPage?: number;
}

export function InsightHistoryAuditTrail({
  stats,
  itemsPerPage = 5,
}: InsightHistoryAuditTrailProps) {
  const [historyPage, setHistoryPage] = useState(1);
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(null);

  const { data: historyRecs, isLoading: historyLoading } = useQuery({
    queryKey: ['recommendations', 'history', historyPage, itemsPerPage],
    queryFn: () => recommendationsApi.getHistory((historyPage - 1) * itemsPerPage, itemsPerPage),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchInterval: false,
  });

  const toggleExpand = (id: number) => {
    setExpandedHistoryId((prev) => (prev === id ? null : id));
  };

  const getCategoryClass = (category: string) => {
    const cat = category.toUpperCase();
    if (cat.includes('SLEEP')) return 'category-sleep';
    if (cat.includes('EMERGENCY')) return 'category-emergency';
    if (cat.includes('TRIGGER')) return 'category-trigger';
    if (cat.includes('MED')) return 'category-med';
    return 'category-default';
  };

  const getCategoryIcon = (category: string) => {
    const cat = category.toUpperCase();
    if (cat.includes('SLEEP')) return <Moon size={13} />;
    if (cat.includes('EMERGENCY')) return <ShieldAlert size={13} />;
    if (cat.includes('TRIGGER')) return <Activity size={13} />;
    if (cat.includes('MED')) return <Pill size={13} />;
    return <BookOpen size={13} />;
  };

  const getActionLabel = (url?: string) => {
    if (!url) return null;
    if (url.includes('lifestyle')) return 'Lifestyle Journal';
    if (url.includes('emergency')) return 'Emergency Plan';
    if (url.includes('medication')) return 'Prescriptions';
    if (url.includes('eeg')) return 'EEG Diagnostics';
    if (url.includes('dashboard')) return 'Overview Dashboard';
    return 'View Resource';
  };

  const getStatusBadge = (rec: RecommendationOut) => {
    if (rec.priority === 'VICTORY') {
      return (
        <span className="history-status-badge status-resolved">
          <Award size={12} /> Target Achieved & Resolved
        </span>
      );
    }
    if (rec.is_active) {
      return (
        <span className="history-status-badge status-active">
          <CircleDot size={12} /> Active In Dashboard
        </span>
      );
    }
    if (rec.is_dismissed) {
      return (
        <span className="history-status-badge status-dismissed">
          <XCircle size={12} /> Dismissed by Patient
        </span>
      );
    }
    return (
      <span className="history-status-badge status-archived">
        <Clock size={12} /> Archived
      </span>
    );
  };

  const formatTimestamp = (dateStr?: string) => {
    if (!dateStr) return 'Recent';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const totalPages = Math.max(1, Math.ceil((stats?.total_generated || 1) / itemsPerPage));

  return (
    <div className="insights-section history-audit-trail-section">
      <div className="section-header-flex">
        <h3 className="section-title" style={{ margin: 0, border: 'none', padding: 0 }}>
          <History size={18} style={{ color: 'var(--color-primary)' }} />
          <span>Insight History & Audit Trail</span>
          {stats?.total_generated !== undefined && (
            <span className="history-total-tag">{stats.total_generated} Logged</span>
          )}
        </h3>
      </div>

      {historyLoading ? (
        <div className="loading-state">
          <Loader2 className="spin-icon" size={20} />
          <span>Loading historical insights...</span>
        </div>
      ) : historyRecs && historyRecs.length > 0 ? (
        <div className="insights-history-list">
          {historyRecs.map((rec) => {
            const isExpanded = expandedHistoryId === rec.id;
            const hasEvidence = rec.evidence_tags && rec.evidence_tags.length > 0;
            const cardStatusClass =
              rec.priority === 'VICTORY'
                ? 'history-resolved'
                : rec.is_active
                ? 'history-active'
                : rec.is_dismissed
                ? 'history-dismissed'
                : '';

            return (
              <div key={rec.id} className={`history-card ${cardStatusClass}`}>
                <div className="history-card-header">
                  <div className="history-badges-row">
                    <span className={`history-category-pill ${getCategoryClass(rec.category)}`}>
                      {getCategoryIcon(rec.category)}
                      {rec.category.replace('_', ' ')}
                    </span>
                    {getStatusBadge(rec)}
                  </div>
                  <div className="history-date-stamp">
                    <Calendar size={12} />
                    <span>{formatTimestamp(rec.created_at)}</span>
                  </div>
                </div>

                <div className="history-card-main">
                  <h4 className="history-card-title">{rec.title.replace(/^✅\s*/, '')}</h4>
                  <p className="history-card-body">{rec.body}</p>
                </div>

                <div className="history-card-header" style={{ marginTop: '4px' }}>
                  <div className="history-status-group">
                    {rec.user_feedback === 'HELPFUL' && (
                      <span className="history-feedback-pill feedback-helpful">
                        <ThumbsUp size={11} /> Marked Helpful
                      </span>
                    )}
                    {rec.user_feedback === 'NOT_HELPFUL' && (
                      <span className="history-feedback-pill feedback-unhelpful">
                        <ThumbsDown size={11} /> Marked Not Helpful
                      </span>
                    )}
                    {rec.user_feedback === 'CLICKED_ACTION' && (
                      <span className="history-feedback-pill feedback-action">
                        <ArrowRight size={11} /> Action Opened
                      </span>
                    )}
                    {rec.action_url && (
                      <a
                        href={rec.action_url}
                        className="history-action-chip"
                        title={`Navigate to ${getActionLabel(rec.action_url)}`}
                      >
                        <span>{getActionLabel(rec.action_url)}</span>
                        <ArrowUpRight size={11} />
                      </a>
                    )}
                  </div>

                  {hasEvidence && (
                    <button
                      type="button"
                      className="history-evidence-toggle"
                      onClick={() => toggleExpand(rec.id)}
                    >
                      {isExpanded ? 'Hide Clinical Sources' : 'View Clinical Evidence'}
                    </button>
                  )}
                </div>

                {isExpanded && hasEvidence && (
                  <div className="history-evidence-details">
                    <strong
                      style={{
                        fontSize: '0.75rem',
                        color: '#1f2937',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      Clinical Sources & Guidance:
                    </strong>
                    {rec.evidence_tags?.map((tag: any, idx: number) => (
                      <div key={idx} className="evidence-tag-item">
                        <strong>• {tag.title || 'Guideline Reference'}</strong>
                        {tag.summary && <p>{tag.summary}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <div
            className="history-pagination-wrapper"
            style={{ display: 'flex', justifyContent: 'center', marginTop: 'var(--space-6)' }}
          >
            <Pagination
              currentPage={historyPage}
              totalPages={totalPages}
              totalItems={stats?.total_generated || historyRecs.length}
              pageSize={itemsPerPage}
              onPageChange={(p) => {
                setHistoryPage(p);
                const el = document.querySelector('.history-audit-trail-section');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              itemName="insights"
            />
          </div>
        </div>
      ) : (
        <div className="empty-state">
          <History size={28} className="empty-icon" />
          <p style={{ margin: 0 }}>No historical recommendations recorded yet.</p>
        </div>
      )}
    </div>
  );
}
