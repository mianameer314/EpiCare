import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';

interface PatientAvatarProps {
  patientId?: number;
  name?: string;
  photoUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showActiveDot?: boolean;
}

export const PatientAvatar: React.FC<PatientAvatarProps> = ({
  patientId,
  name = 'Patient',
  photoUrl,
  size = 'md',
  className = '',
  showActiveDot = false,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);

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

  return (
    <div
      className={`patient-avatar-wrapper avatar-size-${size} ${className}`}
      aria-hidden="true"
    >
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

      {showActiveDot && <span className="avatar-active-dot" />}
    </div>
  );
};
