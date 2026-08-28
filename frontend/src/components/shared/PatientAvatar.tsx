import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { PhotoModalViewer } from '../../features/profile/components/PhotoModalViewer';
import './PatientAvatar.css';

interface PatientAvatarProps {
  patientId?: number;
  name?: string;
  photoUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showActiveDot?: boolean;
  clickable?: boolean;
  onClick?: () => void;
}

export const PatientAvatar: React.FC<PatientAvatarProps> = ({
  patientId,
  name = 'Patient',
  photoUrl,
  size = 'md',
  className = '',
  showActiveDot = false,
  clickable = false,
  onClick,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);
  const [showLightbox, setShowLightbox] = useState(false);

  const initials = name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'PT';

  useEffect(() => {
    let active = true;
    let currentObjectUrl: string | null = null;

    const endpoint = photoUrl || (patientId ? `/connections/patients/${patientId}/photo` : null);

    if (!endpoint) {
      setBlobUrl(null);
      setHasError(false);
      return;
    }

    apiClient
      .getBlob(endpoint)
      .then((blob) => {
        if (!active) return;
        currentObjectUrl = URL.createObjectURL(blob);
        setBlobUrl(currentObjectUrl);
        setHasError(false);
      })
      .catch(() => {
        if (active) {
          setBlobUrl(null);
          setHasError(true);
        }
      });

    return () => {
      active = false;
      if (currentObjectUrl) {
        URL.revokeObjectURL(currentObjectUrl);
      }
    };
  }, [patientId, photoUrl]);

  const isInteractive = Boolean(onClick || (clickable && blobUrl && !hasError));

  return (
    <>
      <div
        className={`patient-avatar-wrapper avatar-size-${size} ${isInteractive ? 'is-clickable' : ''} ${className}`}
        onClick={(e) => {
          if (onClick) {
            e.stopPropagation();
            onClick();
          } else if (clickable && blobUrl && !hasError) {
            e.stopPropagation();
            setShowLightbox(true);
          }
        }}
        role={isInteractive ? 'button' : undefined}
        tabIndex={isInteractive ? 0 : undefined}
        onKeyDown={(e) => {
          if (isInteractive && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            if (onClick) onClick();
            else if (clickable && blobUrl && !hasError) setShowLightbox(true);
          }
        }}
        title={isInteractive ? `Click to view ${name}'s full profile photo` : undefined}
      >
        <div className="patient-avatar-media">
          {blobUrl && !hasError ? (
            <img
              src={blobUrl}
              alt={name}
              className="patient-avatar-img"
              onError={() => setHasError(true)}
            />
          ) : (
            <span className="patient-avatar-initials">{initials}</span>
          )}
        </div>

        {showActiveDot && (
          <div className="avatar-live-pulse-container" title="Active Clinical Focus">
            <span className="avatar-pulse-radar" />
            <span className="avatar-active-dot" />
          </div>
        )}
      </div>

      {showLightbox && blobUrl && (
        <PhotoModalViewer
          isOpen={showLightbox}
          photoUrl={blobUrl}
          onClose={() => setShowLightbox(false)}
          title={`${name} — Profile Photo`}
        />
      )}
    </>
  );
};
