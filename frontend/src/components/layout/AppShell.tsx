import React, { useState, useRef, useEffect, useMemo } from 'react';
import { NavLink, Outlet, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../hooks/useAuth';
import {
  LayoutDashboard,
  BrainCircuit,
  Pill,
  HeartHandshake,
  Siren,
  User as UserIcon,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Activity,
  ShieldCheck,
  ChevronDown,
  Bot,
  ArrowLeft,
  Lightbulb,
  FileText,
  Users,
  Search,
} from 'lucide-react';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useUnsavedChangesContext } from '../../providers/UnsavedChangesProvider';
import { BrandLogo } from '../shared/BrandLogo';
import { PatientAvatar } from '../shared/PatientAvatar';
import { GlobalSOSAlertListener } from '../shared/GlobalSOSAlertListener';
import { apiClient } from '../../api/client';
import { connectionsApi, type ConnectedPatient } from '../../api/connections';
import './AppShell.css';

/* ────────────────────────────────────────────────────
   AppShell — Modern Medical Spatial Layout
   - Patients & Doctors get full clinical spatial sidebar
   - Admins & Caregivers get full-width dedicated console
   - Top Header Bar with Safety Status, SOS Button & Profile Dropdown
   ──────────────────────────────────────────────────── */

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

const patientNavItems: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard size={19} /> },
  { to: '/eeg', label: 'EEG Diagnostics', icon: <BrainCircuit size={19} /> },
  { to: '/records', label: 'Medical Records', icon: <FileText size={19} /> },
  { to: '/medications', label: 'Medications', icon: <Pill size={19} /> },
  { to: '/lifestyle', label: 'Lifestyle & Logs', icon: <Activity size={19} /> },
  { to: '/network', label: 'Care Network', icon: <HeartHandshake size={19} /> },
  { to: '/insights', label: 'Care Insights', icon: <Lightbulb size={19} /> },
  { to: '/emergency', label: 'Emergency Protocol', icon: <Siren size={19} /> },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { safeNavigate, isDirty, confirmNavigation } = useUnsavedChangesContext();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [doctorSearchQuery, setDoctorSearchQuery] = useState('');
  const [mobileCohortLimit, setMobileCohortLimit] = useState(8);

  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const userRole = user?.role?.toUpperCase();
  const isChatRoute = location.pathname === '/chat';
  const hasSidebar = (userRole === 'PATIENT' || userRole === 'DOCTOR' || userRole === 'CARETAKER') && !isChatRoute;

  // Role-specific main navigation items for mobile & quick access
  const roleNavItems = useMemo<NavItem[]>(() => {
    switch (userRole) {
      case 'DOCTOR':
        return [
          { to: '/dashboard', label: 'Neurology Console', icon: <LayoutDashboard size={19} /> },
        ];
      case 'CARETAKER':
        return [
          { to: '/dashboard', label: 'Caregiver Console', icon: <LayoutDashboard size={19} /> },
        ];
      case 'ADMIN':
        return [
          { to: '/dashboard', label: 'Platform Governance Hub', icon: <LayoutDashboard size={19} /> },
        ];
      default:
        return patientNavItems;
    }
  }, [userRole]);

  // Doctor Patients Cohort Query
  const { data: doctorPatients = [], isLoading: doctorPatientsLoading } = useQuery({
    queryKey: ['doctor', 'patients'],
    queryFn: connectionsApi.getDoctorPatients,
    enabled: userRole === 'DOCTOR',
  });

  // Caretaker Patients Cohort Query
  const { data: caretakerPatients = [], isLoading: caretakerPatientsLoading } = useQuery({
    queryKey: ['caretaker', 'patients'],
    queryFn: connectionsApi.getCaretakerPatients,
    enabled: userRole === 'CARETAKER',
  });

  const cohortPatients = userRole === 'DOCTOR' ? doctorPatients : userRole === 'CARETAKER' ? caretakerPatients : [];
  const cohortLoading = userRole === 'DOCTOR' ? doctorPatientsLoading : caretakerPatientsLoading;

  const activePatientId =
    searchParams.get('patient_id')
      ? Number(searchParams.get('patient_id'))
      : (cohortPatients[0]?.patient?.id ?? null);

  const filteredDoctorPatients = useMemo(() => {
    if (!cohortPatients.length) return [];
    let list = [...cohortPatients];
    if (doctorSearchQuery.trim()) {
      const q = doctorSearchQuery.toLowerCase();
      list = list.filter((p: ConnectedPatient) => {
        const name = p.patient?.full_name?.toLowerCase() || '';
        const email = p.patient?.email?.toLowerCase() || '';
        return name.includes(q) || email.includes(q);
      });
    }
    // Always pin active patient to the very top of the list
    if (activePatientId) {
      list.sort((a, b) => {
        if (a.patient?.id === activePatientId) return -1;
        if (b.patient?.id === activePatientId) return 1;
        return 0;
      });
    }
    return list;
  }, [cohortPatients, doctorSearchQuery, activePatientId]);

  // Auto-collapse the sidebar when visiting the profile page, and expand it elsewhere
  useEffect(() => {
    if (location.pathname.startsWith('/profile')) {
      setSidebarCollapsed(true);
    } else {
      setSidebarCollapsed(false);
    }
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const hasSharedPhoto = Boolean(
      user?.profile_photo_available ||
      user?.profile_photo_url ||
      user?.profile_photo_path
    );
    const photoEndpoint = hasSharedPhoto
      ? '/users/me/profile-photo'
      : user?.role === 'DOCTOR'
      ? '/users/me/doctor-profile/photo'
      : null;
    if (!photoEndpoint) {
      setProfilePhotoUrl(null);
      return;
    }
    apiClient.getBlob(photoEndpoint).then((blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setProfilePhotoUrl(objectUrl);
    }).catch(() => {
      if (active) setProfilePhotoUrl(null);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [user?.profile_photo_available, user?.profile_photo_url, user?.profile_photo_path, user?.role]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    if (userDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [userDropdownOpen]);

  const handleConfirmLogout = () => {
    logout();
    navigate('/auth');
  };

  const getRoleLabel = () => {
    switch (userRole) {
      case 'DOCTOR':
        return 'Physician Specialist';
      case 'CARETAKER':
        return 'Authorized Caregiver';
      case 'ADMIN':
        return 'Platform Administrator';
      default:
        return 'Epilepsy Patient';
    }
  };

  // Comprehensive page title mapping for elegant breadcrumbs
  const getPageTitle = () => {
    switch (location.pathname) {
      case '/dashboard':
        return userRole === 'ADMIN'
          ? 'Platform Administration'
          : userRole === 'DOCTOR'
          ? 'Neurology Clinical Console'
          : userRole === 'CARETAKER'
          ? 'Caregiver Care Console'
          : 'Overview Dashboard';
      case '/records':
        return 'Medical Records & Clinical Reports';
      case '/eeg':
        return 'EEG ML Diagnostics';
      case '/medications':
        return 'Prescriptions & Adherence';
      case '/lifestyle':
        return 'Lifestyle & Health Logs';
      case '/network':
        return 'Care Network';
      case '/emergency':
        return 'Emergency Protocol';
      case '/insights':
        return 'Clinical Insights & AI';
      case '/chat':
        return 'AI Clinical Assistant';
      case '/profile':
        return 'Account & Clinical Profile';
      case '/admin':
        return 'Platform Governance Hub';
      default:
        return 'Clinical Workspace';
    }
  };

  // Compact section title for the mobile topbar next to the hamburger menu
  const getMobileSectionLabel = () => {
    switch (location.pathname) {
      case '/dashboard':
        return userRole === 'ADMIN' ? 'Admin' : userRole === 'DOCTOR' ? 'Doctor' : userRole === 'CARETAKER' ? 'Caregiver' : 'Dashboard';
      case '/records':
        return 'Records';
      case '/eeg':
        return 'EEG ML';
      case '/medications':
        return 'Medications';
      case '/lifestyle':
        return 'Lifestyle';
      case '/insights':
        return 'Insights';
      case '/network':
        return 'Care Network';
      case '/emergency':
        return 'Emergency';
      case '/chat':
        return 'Clinical AI';
      case '/profile':
        return 'Profile';
      case '/admin':
        return 'Admin';
      default:
        return 'Workspace';
    }
  };

  return (
    <div
      className={`app-shell ${
        !hasSidebar ? 'no-sidebar' : sidebarCollapsed ? 'sidebar-collapsed' : ''
      }`}
    >
      {/* ── Desktop Sidebar (Patients Only) ── */}
      {hasSidebar && (
        <aside className="app-sidebar glass-sidebar" aria-label="Main navigation">
          {/* ── Brand Header ── */}
          <div className={`sidebar-header ${sidebarCollapsed ? 'header-collapsed' : ''}`}>
            <div className="sidebar-logo">
              <BrandLogo
                size="md"
                showText={!sidebarCollapsed}
                subtitle={userRole === 'DOCTOR' ? 'Clinical System' : 'Neurology AI'}
                to="/dashboard"
              />
            </div>

            <button
              className="sidebar-toggle"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            </button>
          </div>

          {/* ── Navigation Links ── */}
          <nav className="sidebar-nav">
            {userRole === 'DOCTOR' || userRole === 'CARETAKER' ? (
              <div className="sidebar-doctor-cohort-nav">
                <div className="nav-section-label">
                  {!sidebarCollapsed ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Users size={13} style={{ color: 'var(--color-primary)' }} />
                        <span>{userRole === 'DOCTOR' ? 'Patient Cohort' : 'Assigned Patients'}</span>
                      </span>
                      <span className="sidebar-count-badge">{cohortPatients.length}</span>
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center' }} title={`${userRole === 'DOCTOR' ? 'Patient Cohort' : 'Assigned Patients'} (${cohortPatients.length})`}>
                      <Users size={16} />
                    </div>
                  )}
                </div>

                {/* Cohort Search (if expanded and has patients) */}
                {!sidebarCollapsed && cohortPatients.length > 0 && (
                  <div className="sidebar-cohort-search-wrap">
                    <Search size={13} className="sidebar-search-icon" />
                    <input
                      type="text"
                      className="sidebar-cohort-search-input"
                      placeholder={userRole === 'DOCTOR' ? 'Search cohort...' : 'Search patients...'}
                      value={doctorSearchQuery}
                      onChange={(e) => setDoctorSearchQuery(e.target.value)}
                      aria-label="Search patient cohort"
                    />
                    {doctorSearchQuery && (
                      <button
                        type="button"
                        className="sidebar-search-clear"
                        onClick={() => setDoctorSearchQuery('')}
                        aria-label="Clear search"
                      >
                        ×
                      </button>
                    )}
                  </div>
                )}

                {/* Patient Cohort Items */}
                <div className="sidebar-doctor-patient-list">
                  {cohortLoading ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '6px' }}>
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="skeleton" style={{ height: '42px', borderRadius: '12px' }} />
                      ))}
                    </div>
                  ) : filteredDoctorPatients.length === 0 ? (
                    <div className="sidebar-cohort-empty">
                      {!sidebarCollapsed && <span>No patients found</span>}
                    </div>
                  ) : (
                    filteredDoctorPatients.map((p: ConnectedPatient) => {
                      const isSelected = activePatientId === p.patient?.id;

                      return (
                        <button
                          key={p.connection_id}
                          type="button"
                          className={`sidebar-patient-btn ${isSelected ? 'active' : ''}`}
                          onClick={() => {
                            navigate(`/dashboard?patient_id=${p.patient?.id}`);
                          }}
                          title={sidebarCollapsed ? `${p.patient?.full_name} (${p.can_proxy ? 'Proxy Write' : 'Read-Only'})` : undefined}
                        >
                          {isSelected && (
                            <motion.div
                              className="sidebar-active-pill"
                              layoutId="activeDoctorPatientPill"
                              transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                            />
                          )}
                          <PatientAvatar
                            patientId={p.patient?.id}
                            name={p.patient?.full_name}
                            photoUrl={p.patient?.profile_photo_url}
                            size="sm"
                            className="sidebar-patient-avatar"
                            showActiveDot={isSelected}
                          />
                          {!sidebarCollapsed && (
                            <div className="sidebar-patient-text">
                              <span className="sidebar-patient-name">{p.patient?.full_name}</span>
                              <span className="sidebar-patient-sub">
                                {userRole === 'CARETAKER'
                                  ? p.can_proxy
                                    ? 'Proxy Write Access'
                                    : 'Read-Only View'
                                  : p.patient?.email}
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="nav-section-label">
                  {!sidebarCollapsed && <span>Navigation</span>}
                </div>

                {patientNavItems.map((item) => {
                  const isActive = location.pathname === item.to;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={(e) => {
                        if (isDirty && location.pathname !== item.to) {
                          e.preventDefault();
                          safeNavigate(item.to);
                        }
                      }}
                      className={`sidebar-link ${isActive ? 'active' : ''}`}
                      title={sidebarCollapsed ? item.label : undefined}
                    >
                      {isActive && (
                        <motion.div
                          className="sidebar-active-pill"
                          layoutId="activeNavPill"
                          transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                        />
                      )}
                      <span className="sidebar-link-icon">{item.icon}</span>
                      {!sidebarCollapsed && (
                        <span className="sidebar-link-label">{item.label}</span>
                      )}
                    </NavLink>
                  );
                })}
              </>
            )}
          </nav>
        </aside>
      )}

      {/* ── Main Workspace + Persistent 3D Floating Pipe Dock ── */}
      <div className="app-workspace-wrap">
        {/* ── 3D Floating Pipe Header Bar ── */}
        <div className="app-topbar-floating-dock">
          <header className="app-topbar glass-dock-pipe">
            <div className="topbar-left">
            {/* Topbar Brand for Single-Console Layouts (Admin / Doctor / Caretaker / Chat) */}
            {!hasSidebar && (
              <BrandLogo
                size="sm"
                to="/dashboard"
                subtitle={user?.role === 'ADMIN' ? 'Platform Governance' : user?.role === 'PATIENT' ? 'Neurology AI' : 'Clinical System'}
                className="topbar-brand-logo"
              />
            )}

            {!isChatRoute && (
              <div className="mobile-menu-brand-wrap">
                <button
                  className="mobile-menu-toggle"
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
                >
                  {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
                </button>
                <span className="mobile-topbar-page-badge">{getMobileSectionLabel()}</span>
              </div>
            )}

              {/* On Dashboard: Action Cluster (Safety Monitor + AI Assistant + SOS) is docked at the start of the Topbar */}
              {location.pathname === '/dashboard' ? (
                <div className="topbar-actions-cluster">
                  {/* Live Epilepsy Safety Pulse Widget */}
                  <div
                    className="topbar-safety-pill"
                    title="Live System Health & AI Telemetry"
                  >
                    <div className="safety-pulse-dot-wrap">
                      <span className="safety-pulse-ring" />
                      <div className="safety-pulse-dot" />
                    </div>
                    <span className="safety-pill-text">
                      {user?.role === 'PATIENT'
                        ? 'Safety: Active · AI Monitor Online'
                        : user?.role === 'DOCTOR'
                        ? 'Clinical Sync: Active'
                        : user?.role === 'CARETAKER'
                        ? 'Caregiver Relay: Active'
                        : 'System Status: All Systems Operational'}
                    </span>
                    <svg className="live-telemetry-wave" viewBox="0 0 36 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M0 6H8L11 1L15 11L18 4L21 8L24 6H36" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>

                  {/* AI Assistant Button */}
                  <button
                    className="topbar-ai-btn"
                    onClick={() => safeNavigate('/chat')}
                    title="Open AI Medical Assistant"
                  >
                    <Bot size={15} />
                    <span className="ai-btn-text">AI Assistant</span>
                  </button>

                  {/* Quick Emergency SOS Button (Patients only) */}
                  {user?.role === 'PATIENT' && (
                    <button
                      className="topbar-sos-btn"
                      onClick={() => safeNavigate('/emergency')}
                      title="Immediate Emergency Protocol"
                    >
                      <Siren size={16} className="sos-icon-pulse" />
                      <span className="sos-btn-text">Emergency SOS</span>
                    </button>
                  )}
                </div>
              ) : location.pathname !== '/chat' ? (
                /* Contextual Workspace Badge & Back Navigation (Sub-pages only) */
                <div className="topbar-context-badge">
                  <button
                    className="topbar-back-pill"
                    onClick={() => safeNavigate('/dashboard')}
                    title="Return to Main Workspace"
                  >
                    <ArrowLeft size={14} />
                    <span>Dashboard</span>
                  </button>
                  <span className="topbar-page-label">{getPageTitle()}</span>
                </div>
              ) : null}
            </div>

            {/* Top Bar Right Items: Safety Status, SOS Button, User Profile */}
            <div className="topbar-right">
              {/* On sub-pages: Action Cluster smoothly sits on the right */}
              {location.pathname !== '/dashboard' && (
                <div className="topbar-actions-cluster">
                  {/* Live Epilepsy Safety Pulse Widget */}
                  <div
                    className="topbar-safety-pill"
                    title="Live System Health & AI Telemetry"
                  >
                    <div className="safety-pulse-dot-wrap">
                      <span className="safety-pulse-ring" />
                      <div className="safety-pulse-dot" />
                    </div>
                    <span className="safety-pill-text">
                      {user?.role === 'PATIENT'
                        ? 'Safety: Active · AI Monitor Online'
                        : user?.role === 'DOCTOR'
                        ? 'Clinical Sync: Active'
                        : user?.role === 'CARETAKER'
                        ? 'Caregiver Relay: Active'
                        : 'System Status: All Systems Operational'}
                    </span>
                    <svg className="live-telemetry-wave" viewBox="0 0 36 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M0 6H8L11 1L15 11L18 4L21 8L24 6H36" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>

                  {/* AI Assistant Button */}
                  {location.pathname === '/chat' ? (
                    <button
                      className="topbar-ai-btn active-back"
                      onClick={() => safeNavigate('/dashboard')}
                      title="Return to Main Dashboard"
                    >
                      <LayoutDashboard size={14} />
                      <span className="ai-btn-text">Exit to Dashboard</span>
                    </button>
                  ) : (
                    <button
                      className="topbar-ai-btn"
                      onClick={() => safeNavigate('/chat')}
                      title="Open AI Medical Assistant"
                    >
                      <Bot size={15} />
                      <span className="ai-btn-text">AI Assistant</span>
                    </button>
                  )}

                  {/* Quick Emergency SOS Button (Patients only) */}
                  {user?.role === 'PATIENT' && (
                    <button
                      className="topbar-sos-btn"
                      onClick={() => safeNavigate('/emergency')}
                      title="Immediate Emergency Protocol"
                    >
                      <Siren size={16} className="sos-icon-pulse" />
                      <span className="sos-btn-text">Emergency SOS</span>
                    </button>
                  )}
                </div>
              )}

            {/* User Profile Pill & Dropdown */}
            {user && (
              <div className="topbar-profile-container" ref={dropdownRef}>
                <button
                  className={`topbar-user-pill ${userDropdownOpen ? 'active' : ''}`}
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  aria-expanded={userDropdownOpen}
                  aria-haspopup="true"
                  title="Account & Profile Menu"
                >
                  <div className="topbar-user-avatar">
                    {profilePhotoUrl ? <img src={profilePhotoUrl} alt="" /> : (user.full_name?.charAt(0).toUpperCase() || 'U')}
                  </div>
                  <div className="topbar-user-info">
                    <span className="topbar-user-name">{user.full_name}</span>
                    <span className="topbar-user-role">{getRoleLabel()}</span>
                  </div>
                  <ChevronDown size={14} className={`topbar-chevron ${userDropdownOpen ? 'rotated' : ''}`} />
                </button>

                {/* Dropdown Menu */}
                <AnimatePresence>
                  {userDropdownOpen && (
                    <motion.div
                      className="user-dropdown-menu"
                      initial={{ opacity: 0, y: 4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <div className="dropdown-user-header">
                        <div className="dropdown-avatar-circle">
                          {profilePhotoUrl ? <img src={profilePhotoUrl} alt="" /> : (user.full_name?.charAt(0).toUpperCase() || 'U')}
                        </div>
                        <div className="dropdown-user-meta">
                          <div className="dropdown-name">{user.full_name}</div>
                          <div className="dropdown-email">{user.email}</div>
                          <div className="dropdown-badge-row">
                            <span className="glass-badge role-badge">
                              <ShieldCheck size={11} /> {getRoleLabel()}
                            </span>
                            <span className="glass-badge verified-badge">
                              ✓ {user.is_email_verified ? 'Email Verified' : 'Active'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="dropdown-divider" />

                      <div className="dropdown-items-list">
                        {location.pathname !== '/dashboard' && (
                          <button
                            className="dropdown-item-btn"
                            onClick={() => {
                              setUserDropdownOpen(false);
                              safeNavigate('/dashboard');
                            }}
                          >
                            <LayoutDashboard size={16} />
                            <span>Return to Dashboard</span>
                          </button>
                        )}

                        <button
                          className="dropdown-item-btn"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            safeNavigate('/profile');
                          }}
                        >
                          <UserIcon size={16} />
                          <span>Account & Clinical Profile</span>
                        </button>

                        <div className="dropdown-divider" />

                        <button
                          className="dropdown-item-btn logout-item-btn"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            confirmNavigation(() => setLogoutDialogOpen(true));
                          }}
                        >
                          <LogOut size={16} />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </header>
      </div>

        {/* ── Mobile Slide-down Menu (Role-Adaptive) ── */}
        <AnimatePresence>
          {mobileMenuOpen && !isChatRoute && (
            <>
              <motion.div
                className="mobile-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.nav
                className="mobile-menu"
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                aria-label="Mobile navigation"
              >
                {/* ── Mobile User Header ── */}
                <div className="mobile-menu-header">
                  <div className="mobile-user-avatar">
                    {profilePhotoUrl ? (
                      <img src={profilePhotoUrl} alt="" />
                    ) : (
                      user?.full_name?.charAt(0).toUpperCase() || 'U'
                    )}
                  </div>
                  <div className="mobile-user-meta">
                    <span className="mobile-user-name">{user?.full_name || 'EpiCare User'}</span>
                    <span className="mobile-user-role-badge">
                      <ShieldCheck size={11} />
                      <span>{getRoleLabel()}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    className="mobile-menu-close-btn"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="mobile-menu-scrollable">
                  {/* ── Role Main Navigation ── */}
                  <div className="mobile-section-label">Navigation</div>
                  <div className="mobile-nav-group">
                    {roleNavItems.map((item) => {
                      const isActive = location.pathname === item.to;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          className={`mobile-link ${isActive ? 'active' : ''}`}
                          onClick={(e) => {
                            setMobileMenuOpen(false);
                            if (isDirty && location.pathname !== item.to) {
                              e.preventDefault();
                              safeNavigate(item.to);
                            }
                          }}
                        >
                          <span className="mobile-link-icon">{item.icon}</span>
                          <span className="mobile-link-label">{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>

                  {/* ── Doctor & Caretaker Patient Cohort Mobile Section ── */}
                  {(userRole === 'DOCTOR' || userRole === 'CARETAKER') && (
                    <div className="mobile-cohort-section">
                      <div className="mobile-divider" />
                      <div className="mobile-section-label">
                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Users size={13} style={{ color: 'var(--color-primary)' }} />
                          <span>{userRole === 'DOCTOR' ? 'Patient Cohort' : 'Assigned Patients'}</span>
                        </span>
                        <span className="sidebar-count-badge">{cohortPatients.length}</span>
                      </div>

                      {cohortPatients.length > 0 && (
                        <div className="mobile-cohort-search-wrap">
                          <Search size={13} className="sidebar-search-icon" />
                          <input
                            type="text"
                            className="sidebar-cohort-search-input"
                            placeholder={userRole === 'DOCTOR' ? 'Search patients...' : 'Search assigned...'}
                            value={doctorSearchQuery}
                            onChange={(e) => setDoctorSearchQuery(e.target.value)}
                            aria-label="Search patient cohort"
                          />
                          {doctorSearchQuery && (
                            <button
                              type="button"
                              className="sidebar-search-clear"
                              onClick={() => setDoctorSearchQuery('')}
                              aria-label="Clear search"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      )}

                      <div className="mobile-cohort-list">
                        {cohortLoading ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '4px' }}>
                            {[1, 2].map((i) => (
                              <div key={i} className="skeleton" style={{ height: '40px', borderRadius: '12px' }} />
                            ))}
                          </div>
                        ) : filteredDoctorPatients.length === 0 ? (
                          <div className="sidebar-cohort-empty">No patients found</div>
                        ) : (
                          <>
                            {filteredDoctorPatients.slice(0, mobileCohortLimit).map((p: ConnectedPatient) => {
                              const isSelected = activePatientId === p.patient?.id;
                              return (
                                <button
                                  key={p.connection_id}
                                  type="button"
                                  className={`mobile-patient-btn ${isSelected ? 'active' : ''}`}
                                  onClick={() => {
                                    setMobileMenuOpen(false);
                                    navigate(`/dashboard?patient_id=${p.patient?.id}`);
                                  }}
                                >
                                  <PatientAvatar
                                    patientId={p.patient?.id}
                                    name={p.patient?.full_name}
                                    photoUrl={p.patient?.profile_photo_url}
                                    size="sm"
                                    className="sidebar-patient-avatar"
                                    showActiveDot={isSelected}
                                  />
                                  <div className="sidebar-patient-text">
                                    <span className="sidebar-patient-name">{p.patient?.full_name}</span>
                                    <span className="sidebar-patient-sub">
                                      {userRole === 'CARETAKER'
                                        ? p.can_proxy
                                          ? 'Proxy Write Access'
                                          : 'Read-Only View'
                                        : p.patient?.email}
                                    </span>
                                  </div>
                                  {isSelected && (
                                    <span className="mobile-patient-selected-badge">Active</span>
                                  )}
                                </button>
                              );
                            })}

                            {filteredDoctorPatients.length > mobileCohortLimit && (
                              <button
                                type="button"
                                className="mobile-cohort-more-btn"
                                onClick={() => setMobileCohortLimit((prev) => prev + 12)}
                              >
                                <span>
                                  Show More ({filteredDoctorPatients.length - mobileCohortLimit} remaining)
                                </span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </motion.nav>
            </>
          )}
        </AnimatePresence>

        {/* ── Main Workspace Content with Instant Smooth Page Transitions ── */}
        <main className={`app-main ${location.pathname === '/chat' ? 'app-main-no-padding' : ''}`}>
          <div className={`app-content-container ${location.pathname === '/chat' ? 'app-content-no-padding' : ''}`}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{
                duration: 0.12,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="page-transition-wrap"
            >
              <Outlet />
            </motion.div>
          </div>
        </main>
      </div>

      {/* ── Global High-Priority Emergency SOS Alert & Siren Overlay ── */}
      <GlobalSOSAlertListener />

      {/* ── Sign Out Confirmation Dialog ── */}
      <ConfirmDialog
        isOpen={logoutDialogOpen}
        title="Sign Out of EpiCare?"
        description="Are you sure you want to end your session? You will need your email and password to log in again."
        confirmText="Yes, Sign Out"
        cancelText="Stay Signed In"
        variant="warning"
        onConfirm={handleConfirmLogout}
        onClose={() => setLogoutDialogOpen(false)}
      />
    </div>
  );
}
