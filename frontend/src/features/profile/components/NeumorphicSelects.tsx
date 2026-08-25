import { useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import type { SelectorOption } from '../utils/constants';

export interface NeumorphicMultiSelectProps {
  id: string;
  label: string;
  values: string[];
  options: SelectorOption[];
  placeholder: string;
  onChange: (values: string[]) => void;
}

export function NeumorphicMultiSelect({
  id,
  label,
  values,
  options,
  placeholder,
  onChange,
}: NeumorphicMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const allSelected = options.length > 0 && values.length === options.length;
  const selectedLabels = values
    .map((value) => options.find((option) => option.value === value)?.label || value)
    .join(', ');

  const toggleValue = (value: string) => {
    onChange(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  };

  return (
    <div id={id} className="profile-neumorphic-select-wrap">
      <div className="profile-field-label">{label}</div>
      <button
        type="button"
        className={`profile-neumorphic-select ${open ? 'open' : ''}`}
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span className={values.length ? '' : 'placeholder'}>{selectedLabels || placeholder}</span>
        <ChevronDown size={15} className={open ? 'rotate-180' : ''} />
      </button>
      {open && (
        <div className="profile-neumorphic-menu" role="listbox" aria-label={label}>
          <button
            type="button"
            className="profile-neumorphic-menu-action"
            onClick={() => onChange(allSelected ? [] : options.map((option) => option.value))}
          >
            {allSelected ? 'Clear all' : 'Select all'}
          </button>
          {options.map((option) => {
            const selected = values.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                className={`profile-neumorphic-option ${selected ? 'selected' : ''}`}
                onClick={() => toggleValue(option.value)}
                role="option"
                aria-selected={selected}
              >
                <span>{option.label}</span>
                {selected && <Check size={14} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface NeumorphicRangeSelectProps {
  id: string;
  label: string;
  startValue?: string;
  endValue?: string;
  options: SelectorOption[];
  startPlaceholder: string;
  endPlaceholder: string;
  onChange: (startValue: string | undefined, endValue: string | undefined) => void;
}

export function NeumorphicRangeSelect({
  id,
  label,
  startValue,
  endValue,
  options,
  startPlaceholder,
  endPlaceholder,
  onChange,
}: NeumorphicRangeSelectProps) {
  const [openPart, setOpenPart] = useState<'start' | 'end' | null>(null);
  const startIndex = options.findIndex((option) => option.value === startValue);
  const endIndex = options.findIndex((option) => option.value === endValue);
  const invalidRange = startIndex >= 0 && endIndex >= 0 && endIndex < startIndex;
  const startLabel = options.find((option) => option.value === startValue)?.label || startPlaceholder;
  const endLabel = options.find((option) => option.value === endValue)?.label || endPlaceholder;

  const renderMenu = (part: 'start' | 'end') => {
    const currentValue = part === 'start' ? startValue : endValue;
    return (
      <div className="profile-neumorphic-menu profile-range-menu" role="listbox" aria-label={`${label} ${part}`}>
        <button
          type="button"
          className="profile-neumorphic-menu-action"
          onClick={() => {
            if (part === 'start') {
              onChange(undefined, endValue);
            } else {
              onChange(startValue, undefined);
            }
            setOpenPart(null);
          }}
        >
          Clear selection
        </button>
        {options.map((option) => {
          const selected = option.value === currentValue;
          return (
            <button
              key={option.value}
              type="button"
              className={`profile-neumorphic-option ${selected ? 'selected' : ''}`}
              onClick={() => {
                if (part === 'start') {
                  onChange(option.value, endValue);
                } else {
                  onChange(startValue, option.value);
                }
                setOpenPart(null);
              }}
              role="option"
              aria-selected={selected}
            >
              <span>{option.label}</span>
              {selected && <Check size={14} />}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div id={id} className="profile-neumorphic-select-wrap">
      <div className="profile-field-label">{label}</div>
      <div className="profile-range-grid">
        <div className="profile-range-part">
          <span>From</span>
          <button
            type="button"
            className={`profile-neumorphic-select ${openPart === 'start' ? 'open' : ''}`}
            onClick={() => setOpenPart(openPart === 'start' ? null : 'start')}
            aria-expanded={openPart === 'start'}
          >
            <span className={startValue ? '' : 'placeholder'}>{startLabel}</span>
            <ChevronDown size={15} className={openPart === 'start' ? 'rotate-180' : ''} />
          </button>
          {openPart === 'start' && renderMenu('start')}
        </div>
        <div className="profile-range-part">
          <span>To</span>
          <button
            type="button"
            className={`profile-neumorphic-select ${openPart === 'end' ? 'open' : ''}`}
            onClick={() => setOpenPart(openPart === 'end' ? null : 'end')}
            aria-expanded={openPart === 'end'}
          >
            <span className={endValue ? '' : 'placeholder'}>{endLabel}</span>
            <ChevronDown size={15} className={openPart === 'end' ? 'rotate-180' : ''} />
          </button>
          {openPart === 'end' && renderMenu('end')}
        </div>
      </div>
      {invalidRange && <div className="profile-range-error">The end of the range must be after the start.</div>}
    </div>
  );
}
