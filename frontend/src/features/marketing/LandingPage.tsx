/**
 * EpiCare Marketing — Landing Page Orchestrator
 * ===============================================
 * Composes all 13 sections into a single premium landing page.
 * Wrapped in MarketingMotionProvider for reduced-motion support.
 */
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { MarketingMotionProvider } from './components/MarketingMotion';
import { AnnouncementBar } from './components/AnnouncementBar';
import { MarketingNavbar } from './components/MarketingNavbar';
import { Hero } from './components/Hero';
import { TrustStrip } from './components/TrustStrip';
import { HowItWorks } from './components/HowItWorks';
import { ProductPreview } from './components/ProductPreview';
import { FeatureBento } from './components/FeatureBento';
import { SafetySection } from './components/SafetySection';
import { LifestyleStory } from './components/LifestyleStory';
import { FAQ } from './components/FAQ';
import { FinalCTA } from './components/FinalCTA';
import { MarketingFooter } from './components/MarketingFooter';

import './styles/marketing-tokens.css';
import './styles/marketing.css';

export function LandingPage() {
  const { isAuthenticated, isLoading, user } = useAuth();

  // Already signed in or cached session present? Go straight to the app immediately.
  if (isAuthenticated || user) {
    return <Navigate to="/dashboard" replace />;
  }

  // If session is currently being determined, avoid flashing the marketing page
  if (isLoading) {
    return null;
  }

  return (
    <MarketingMotionProvider>
      <div className="marketing">
        <AnnouncementBar />
        <MarketingNavbar />
        <main>
          <Hero />
          <TrustStrip />
          <HowItWorks />
          <ProductPreview />
          <FeatureBento />
          <SafetySection />
          <LifestyleStory />
          <FAQ />
          <FinalCTA />
        </main>
        <MarketingFooter />
      </div>
    </MarketingMotionProvider>
  );
}
