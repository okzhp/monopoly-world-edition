import React, { useEffect } from 'react';
import type { TileDefinition } from '@monopoly/core';
import { useColorGroupPalette } from '../theme/ColorTheme.js';
import { useDeedPlacement } from '../utils/deedPlacement.js';

interface DeedDialogProps {
  label: string;
  title: string;
  tile?: TileDefinition;
  theme?: { border: string; header: string };
  cardClass: string;
  onClose?: () => void;
  children: React.ReactNode;
}

export function DeedDialog({ label, title, tile, theme, cardClass, onClose, children }: DeedDialogProps) {
  const overlay = useDeedPlacement();
  const palette = useColorGroupPalette();
  const group = tile?.colorGroup ? palette[tile.colorGroup] : null;
  const utility = tile?.type === 'UTILITY';
  const border = theme?.border ?? group?.bg ?? (utility ? '#0d9488' : '#2563eb');
  const header = theme?.header ?? group?.bg ?? (utility ? '#0f766e' : '#1d4ed8');

  useEffect(() => {
    if (!onClose) return;
    const handleEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  return <div ref={overlay} role="dialog" aria-modal="true" aria-label={label}
    className="deed-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-950/20 p-4"
    onClick={event => { if (event.target === event.currentTarget) onClose?.(); }}>
    <div data-land={tile?.price !== undefined} className={'deed-sheet ' + cardClass}
      style={{ borderColor: border, '--deed-header-ink': group?.text ?? '#fff' } as React.CSSProperties}>
      <div className="deed-header" style={{ backgroundColor: header }}>
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  </div>;
}
