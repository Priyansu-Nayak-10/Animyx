'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DropdownOption {
  value: string;
  label: string;
  group?: string;
  icon?: ReactNode;
  disabled?: boolean;
}

interface BaseDropdownProps {
  options: DropdownOption[];
  placeholder?: string;
  ariaLabel?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  triggerClassName?: string;
  triggerStyle?: import('react').CSSProperties;
  panelClassName?: string;
  renderTrigger?: (ctx: {
    open: boolean;
    selectedCount: number;
    selectedOption?: DropdownOption;
  }) => ReactNode;
  footerActions?: Array<{
    label: string;
    icon?: ReactNode;
    danger?: boolean;
    onClick: () => void;
  }>;
  onOpenChange?: (open: boolean) => void;
  align?: 'left' | 'right';
  disabled?: boolean;
}

interface SingleDropdownProps extends BaseDropdownProps {
  multiple?: false;
  value: string;
  onChange: (value: string) => void;
  values?: never;
  onChangeValues?: never;
}

interface MultiDropdownProps extends BaseDropdownProps {
  multiple: true;
  values: string[];
  onChangeValues: (values: string[]) => void;
  value?: never;
  onChange?: never;
}

export type DropdownProps = SingleDropdownProps | MultiDropdownProps;

export function Dropdown(props: DropdownProps) {
  const {
    options,
    placeholder = 'Select...',
    ariaLabel,
    searchable,
    searchPlaceholder = 'Search...',
    triggerClassName,
    triggerStyle,
    panelClassName,
    renderTrigger,
    footerActions,
    onOpenChange,
    align = 'left',
    disabled = false,
  } = props;

  const isMultiple = props.multiple === true;
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const typeAheadRef = useRef<{ buffer: string; timer: number | null }>({
    buffer: '',
    timer: null,
  });

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  }>({ top: 0, left: 0, width: 220, openUpward: false });

  const showSearch = searchable ?? options.length > 10;

  const setMenuOpen = useCallback(
    (next: boolean) => {
      setOpen(next);
      onOpenChange?.(next);
      if (!next) {
        setQuery('');
      }
    },
    [onOpenChange],
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const mobile = window.innerWidth < 768;
    setIsMobile(mobile);
    if (mobile) return;

    const rect = el.getBoundingClientRect();
    const estimatedHeight = Math.min(340, options.length * 40 + (showSearch ? 52 : 16));
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const panelWidth = Math.max(rect.width, 208);
    const left =
      align === 'right'
        ? Math.max(8, rect.right - panelWidth)
        : Math.min(rect.left, window.innerWidth - panelWidth - 8);

    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left: Math.max(8, left),
      width: panelWidth,
      openUpward,
    });
  }, [align, options.length, showSearch]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onResizeOrScroll = () => updatePosition();
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKeyDown);

    const raf = window.requestAnimationFrame(() => {
      if (showSearch) {
        searchInputRef.current?.focus();
      } else {
        panelRef.current?.focus();
      }
    });

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, updatePosition, setMenuOpen, showSearch]);

  const selectedSingle = !isMultiple
    ? options.find((o) => o.value === props.value)
    : undefined;
  const selectedCount = isMultiple ? props.values.length : selectedSingle ? 1 : 0;

  const isSelected = (val: string) =>
    isMultiple ? props.values.includes(val) : props.value === val;

  const handleSelect = (opt: DropdownOption) => {
    if (opt.disabled) return;
    if (isMultiple) {
      const exists = props.values.includes(opt.value);
      const next = exists
        ? props.values.filter((v) => v !== opt.value)
        : [...props.values, opt.value];
      props.onChangeValues(next);
    } else {
      props.onChange(opt.value);
      setMenuOpen(false);
      triggerRef.current?.focus();
    }
  };

  const handlePanelKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (filteredOptions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredOptions.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? filteredOptions.length - 1 : prev - 1));
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(filteredOptions.length - 1);
      return;
    }
    if (e.key === 'Enter' || (e.key === ' ' && !showSearch)) {
      e.preventDefault();
      const target = filteredOptions[activeIndex];
      if (target) handleSelect(target);
      return;
    }

    // Type-ahead when not focused in search input
    if (
      !showSearch &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      const buf = (typeAheadRef.current.buffer + e.key).toLowerCase();
      typeAheadRef.current.buffer = buf;
      if (typeAheadRef.current.timer) window.clearTimeout(typeAheadRef.current.timer);
      typeAheadRef.current.timer = window.setTimeout(() => {
        typeAheadRef.current.buffer = '';
      }, 600);

      const matchIdx = filteredOptions.findIndex((o) =>
        o.label.toLowerCase().startsWith(buf),
      );
      if (matchIdx >= 0) setActiveIndex(matchIdx);
    }
  };

  const renderPanel = () => (
    <div
      ref={panelRef}
      tabIndex={-1}
      role="listbox"
      id={listboxId}
      aria-label={ariaLabel || placeholder}
      aria-multiselectable={isMultiple || undefined}
      onKeyDown={handlePanelKeyDown}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'flex flex-col overflow-hidden border border-border bg-elevated text-text shadow-2xl focus:outline-none',
        'motion-safe:animate-page-fade',
        isMobile
          ? 'fixed inset-x-0 bottom-0 z-50 max-h-[75vh] rounded-t-2xl p-3'
          : 'fixed z-50 max-h-[340px] rounded-2xl p-1.5',
        panelClassName,
      )}
      style={
        isMobile
          ? undefined
          : {
              left: coords.left,
              minWidth: coords.width,
              maxWidth: Math.max(coords.width, window.innerWidth - coords.left - 12),
              ...(coords.openUpward
                ? { bottom: window.innerHeight - coords.top }
                : { top: coords.top }),
            }
      }
    >
      {isMobile && (
        <div className="mb-2 flex items-center justify-between border-b border-border pb-2">
          <span className="font-heading text-sm font-semibold text-text">
            {ariaLabel || placeholder}
          </span>
          <button
            type="button"
            aria-label="Close dropdown"
            onClick={() => setMenuOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:text-text cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {showSearch && (
        <div className="mb-1.5 flex items-center gap-2 rounded-xl border border-input-border bg-input-bg px-2.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-9 min-w-0 flex-1 bg-transparent text-xs text-text placeholder:text-muted focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                setActiveIndex(0);
              }}
              className="text-muted hover:text-text cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div className="overflow-y-auto space-y-0.5">
        {filteredOptions.length === 0 ? (
          <p className="px-3 py-4 text-center text-xs text-muted">No options found.</p>
        ) : (
          filteredOptions.map((opt, idx) => {
            const selected = isSelected(opt.value);
            const highlighted = idx === activeIndex;
            const prevGroup = idx > 0 ? filteredOptions[idx - 1]?.group : undefined;
            const showGroupHeader = Boolean(opt.group && opt.group !== prevGroup);

            return (
              <div key={opt.value}>
                {showGroupHeader && (
                  <div
                    role="presentation"
                    className={cn(
                      'px-3 pb-1 text-[10px] font-semibold tracking-wider text-muted uppercase',
                      idx > 0 ? 'mt-1.5 border-t border-border/60 pt-2' : 'pt-1',
                    )}
                  >
                    {opt.group}
                  </div>
                )}
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  disabled={opt.disabled}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSelect(opt);
                  }}
                  className={cn(
                    'flex min-h-9 w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-xs transition-colors cursor-pointer disabled:opacity-40',
                    selected
                      ? 'bg-accent-tint font-semibold text-accent'
                      : highlighted
                        ? 'bg-white/[0.07] text-text'
                        : 'text-text hover:bg-white/[0.05]',
                  )}
                >
                  <span className={cn('flex items-center gap-2', !opt.disabled && 'truncate')}>
                    {opt.icon}
                    <span className={opt.disabled ? 'whitespace-normal leading-relaxed' : 'truncate'}>
                      {opt.label}
                    </span>
                  </span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />}
                </button>
              </div>
            );
          })
        )}
      </div>

      {isMultiple && props.values.length > 0 && (
        <div className="mt-1.5 flex items-center justify-between border-t border-border pt-1.5 px-1">
          <span className="text-[11px] text-muted tabular-nums">
            {props.values.length} selected
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              props.onChangeValues([]);
            }}
            className="rounded-lg px-2 py-1 text-[11px] font-semibold text-accent hover:bg-accent-tint cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      {(footerActions ?? []).map(
        (action, idx) => (
          <button
            key={action.label}
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setMenuOpen(false);
              action.onClick();
            }}
            className={cn(
              'flex min-h-9 w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-medium cursor-pointer',
              idx === 0 && 'mt-1.5 border-t border-border pt-1.5',
              action.danger
                ? 'text-status-dropped hover:bg-status-dropped/10'
                : 'text-text hover:bg-white/[0.05]',
            )}
          >
            {action.icon}
            <span>{action.label}</span>
          </button>
        ),
      )}
    </div>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        style={triggerStyle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (disabled) return;
          setMenuOpen(!open);
        }}
        className={cn(
          renderTrigger
            ? 'focus-visible:outline-2 focus-visible:outline-accent cursor-pointer'
            : 'inline-flex h-10 items-center justify-between gap-2 rounded-[11px] border border-input-border bg-input-bg px-3 text-xs font-medium text-text transition-colors hover:border-accent/50 focus-visible:outline-2 focus-visible:outline-accent cursor-pointer disabled:opacity-50',
          triggerClassName,
        )}
      >
        {renderTrigger ? (
          renderTrigger({ open, selectedCount, selectedOption: selectedSingle })
        ) : (
          <>
            <span className="flex items-center gap-1.5 truncate">
              <span className="truncate">{selectedSingle?.label || placeholder}</span>
              {isMultiple && selectedCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-tint px-1 text-[10px] font-bold text-accent tabular-nums">
                  {selectedCount}
                </span>
              )}
            </span>
            <ChevronDown
              className={cn('h-3.5 w-3.5 shrink-0 text-muted transition-transform', open && 'rotate-180')}
              aria-hidden="true"
            />
          </>
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {isMobile && (
              <div
                className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(false);
                }}
              />
            )}
            {renderPanel()}
          </>,
          document.body,
        )}
    </>
  );
}
