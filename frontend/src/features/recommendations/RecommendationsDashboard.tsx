import { useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Lightbulb, 
  AlertTriangle, 
  Loader2, 
  History,
  RotateCw,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { recommendationsApi } from './api';
import { RecommendationCard } from './components/RecommendationCard';
import { InsightHistoryAuditTrail } from './components/InsightHistoryAuditTrail';
import { useToast } from '../../providers/ToastProvider';
import './RecommendationsDashboard.css';

export function RecommendationsDashboard() {
  const queryClient = useQueryClient();
  const [isGenerating, setIsGenerating] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const historyRef = useRef<HTMLDivElement>(null);
  const toast = useToast();

  const { data: activeRecs, isLoading: activeLoading, refetch: refetchActive } = useQuery({
    queryKey: ['recommendations', 'active'],
    queryFn: () => recommendationsApi.getActive(),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchInterval: false,
  });

  const { data: stats, refetch: refetchStats } = useQuery({
    queryKey: ['recommendations', 'stats'],
    queryFn: () => recommendationsApi.getAnalytics(),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchInterval: false,
  });

  const handleCardDismiss = () => {
    queryClient.invalidateQueries({ queryKey: ['recommendations'] });
    refetchActive();
    refetchStats();
  };

  const handleRegenerate = async () => {
    try {
      setIsGenerating(true);
      await recommendationsApi.regenerate();
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });
      refetchActive();
      refetchStats();
      toast.success('Insights refreshed based on your latest lifestyle logs.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to regenerate recommendations.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleHistory = () => {
    const nextState = !showHistory;
    setShowHistory(nextState);
    if (nextState) {
      setTimeout(() => {
        historyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  };

  return (
    <div className="insights-dashboard">
      {/* Top Unified Horizontal Neumorphic Stats Bar */}
      <div className="insights-unified-stats-bar">
        <div className="stat-item">
          <span className="stat-item-label">Active Insights</span>
          <span className="stat-item-value active-val">{activeRecs ? activeRecs.length : 0}</span>
        </div>

        <div className="stat-divider" />

        <div className="stat-item">
          <span className="stat-item-label">Total Insights</span>
          <span className="stat-item-value">{stats?.total_generated ?? 0}</span>
        </div>

        <div className="stat-divider" />

        <div className="stat-item">
          <span className="stat-item-label">Helpful Feedback</span>
          <span className="stat-item-value helpful-val">{stats?.total_helpful ?? 0}</span>
        </div>

        <div className="stat-divider" />

        <div className="stat-item">
          <span className="stat-item-label">Not Helpful</span>
          <span className="stat-item-value unhelpful-val">{stats?.total_not_helpful ?? 0}</span>
        </div>

        <div className="stat-divider" />

        <div className="stat-item">
          <span className="stat-item-label">Insights Dismissed</span>
          <span className="stat-item-value dismissed-val">{stats?.total_dismissed ?? 0}</span>
        </div>
      </div>

      {/* Active Recommendations Section */}
      <div className="insights-section">
        <div className="section-header-flex">
          <h3 className="section-title" style={{ margin: 0, border: 'none', padding: 0 }}>
            <AlertTriangle size={18} />
            <span>Actionable Insights (Active)</span>
          </h3>

          {/* Action Switch Buttons Experience */}
          <div className="insights-header-actions">
            <button
              type="button"
              className={`history-toggle-btn ${showHistory ? 'active' : ''}`}
              onClick={handleToggleHistory}
              title={showHistory ? 'Hide History & Audit Trail' : 'View History & Audit Trail'}
            >
              <History size={15} />
              <span>{showHistory ? 'Hide History Insights' : 'History Insights'}</span>
              {stats?.total_generated !== undefined && (
                <span className="history-count-pill">{stats.total_generated}</span>
              )}
              {showHistory ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            <button 
              type="button"
              className="refresh-btn" 
              onClick={handleRegenerate}
              disabled={isGenerating}
            >
              {isGenerating ? <Loader2 className="spin-icon" size={15} /> : <RotateCw size={15} />}
              <span>{isGenerating ? 'Analyzing...' : 'Refresh Insights'}</span>
            </button>
          </div>
        </div>

        {activeLoading ? (
          <div className="loading-state">
            <Loader2 className="spin-icon" size={24} />
            <span>Analyzing recent health logs...</span>
          </div>
        ) : activeRecs && activeRecs.length > 0 ? (
          <div className="insights-grid">
            {activeRecs.map((rec) => (
              <RecommendationCard 
                key={rec.id} 
                recommendation={rec} 
                onDismiss={handleCardDismiss}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <Lightbulb size={36} className="empty-icon" />
            <h4 style={{ margin: '0 0 8px 0', fontSize: '1.1rem', fontWeight: 700, color: '#1e3d2b' }}>You're all caught up!</h4>
            <p style={{ margin: 0, maxWidth: '440px', lineHeight: 1.5 }}>No active lifestyle alerts or routine reminders at this time. Keep logging your daily metrics!</p>
          </div>
        )}
      </div>

      {/* Dedicated Animated History & Audit Trail Component */}
      <AnimatePresence>
        {showHistory && (
          <motion.div
            ref={historyRef}
            key="history-audit-trail-container"
            initial={{ opacity: 0, height: 0, y: -12 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -12 }}
            transition={{ duration: 0.35, ease: 'easeInOut' }}
            style={{ overflow: 'hidden' }}
          >
            <InsightHistoryAuditTrail stats={stats} itemsPerPage={5} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}