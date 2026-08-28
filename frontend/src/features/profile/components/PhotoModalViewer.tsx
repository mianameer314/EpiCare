import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import './PhotoModalViewer.css';

interface PhotoModalViewerProps {
  isOpen: boolean;
  photoUrl: string | null;
  onClose: () => void;
  title?: string;
}

export function PhotoModalViewer({
  isOpen,
  photoUrl,
  onClose,
  title = 'Full profile photo',
}: PhotoModalViewerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !photoUrl || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="profile-photo-modal"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="profile-photo-modal-content"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="profile-photo-modal-close"
          aria-label="Close photo viewer"
          onClick={onClose}
        >
          <X size={20} />
        </button>
        <img src={photoUrl} alt={title} className="profile-full-photo" />
      </div>
    </div>,
    document.body
  );
}
