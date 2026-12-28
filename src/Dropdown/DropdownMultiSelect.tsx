import React, { useEffect, useRef, useState } from 'react';
import BaseDropdown from 'react-bootstrap/Dropdown';
import { defineMessages, useIntl } from 'react-intl';
import Button from '../Button';
import Form from '../Form';
import Icon from '../Icon';

const messages = defineMessages({
  search: {
    id: 'pgn.Dropdown.MultiSelect.search',
    defaultMessage: 'Search {label}',
    description: 'Label and placeholder for the search field in a multi-select dropdown.',
  },
  count: {
    id: 'pgn.Dropdown.MultiSelect.count',
    defaultMessage: 'Showing {visible, number} of {total, number}',
    description: 'Number of visible options and total number of options.',
  },
  more: {
    id: 'pgn.Dropdown.MultiSelect.more',
    defaultMessage: 'More results available. Refine your search.',
    description: 'Hint when the application only returned part of the matching options.',
  },
  empty: {
    id: 'pgn.Dropdown.MultiSelect.empty',
    defaultMessage: 'No results',
    description: 'Shown when no dropdown options match the search.',
  },
});

export interface DropdownOption {
  value: string;
  label: string;
  description?: string;
  group?: string;
  groupIcon?: React.ComponentType;
}

export interface DropdownMultiSelectProps {
  /** Unique identifier for the toggle. */
  id: string;
  /** Toggle label and accessible name for the checkbox group. */
  label: string;
  /** Options with unique values. Options sharing a group are displayed together. */
  options: DropdownOption[];
  /** All selections, including those outside the current search results. */
  selectedValues: string[];
  /** Called with the next selection and the option that changed. */
  onChange: (values: string[], option: DropdownOption) => void;
  /** Enable local search by label and description. */
  isSearchable?: boolean;
  /** Delegate search to the caller instead of filtering options locally. */
  onSearchChange?: (query: string) => void;
  /** Total matching results when supplying a subset from a remote search. */
  totalCount?: number;
  /** Prevent new selections but allow selected options to be removed. */
  disableUnselected?: boolean;
  /** Optional leading icon on the toggle. */
  iconBefore?: React.ComponentType;
  /** Omit the toggle's caret. */
  hideCaret?: boolean;
}

function DropdownMultiSelect({
  id, label, options, selectedValues, onChange, isSearchable, onSearchChange, totalCount,
  disableUnselected, iconBefore, hideCaret,
}: DropdownMultiSelectProps) {
  const { formatMessage, formatNumber, locale } = useIntl();
  const [show, setShow] = useState(false);
  const [query, setQuery] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = new Set(selectedValues);
  const searchLabel = formatMessage(messages.search, { label });
  const term = query.trim().toLocaleLowerCase(locale);
  const visible = isSearchable && !onSearchChange && term
    ? options.filter(option => [option.label, option.description].some(
      text => text?.toLocaleLowerCase(locale).includes(term),
    ))
    : options;
  const groups = new Map<string, DropdownOption[]>();
  visible.forEach(option => {
    const group = option.group || '';
    if (!groups.has(group)) { groups.set(group, []); }
    groups.get(group)?.push(option);
  });

  useEffect(() => {
    if (show) {
      menuRef.current?.querySelector<HTMLInputElement>('input:enabled')?.focus();
    }
  }, [show]);

  const toggle = (option: DropdownOption) => {
    const next = selected.has(option.value)
      ? selectedValues.filter(value => value !== option.value)
      : [...selectedValues, option.value];
    onChange(next, option);
  };

  return (
    <BaseDropdown
      className="pgn__dropdown"
      show={show}
      onToggle={setShow}
      onBlur={(event: React.FocusEvent<HTMLDivElement>) => {
        // Clicking a checkbox label can temporarily move focus to the document.
        const { relatedTarget, currentTarget } = event;
        if (relatedTarget instanceof Element && !currentTarget.contains(relatedTarget)) {
          setShow(false);
        }
      }}
    >
      <BaseDropdown.Toggle
        as={Button}
        id={id}
        iconBefore={iconBefore}
        bsPrefix={hideCaret ? 'pgn__dropdown-toggle-no-caret' : undefined}
        variant={selectedValues.length ? 'primary' : 'outline-primary'}
        aria-haspopup={false}
        aria-controls={show ? `${id}-options` : undefined}
      >
        {label}{selectedValues.length > 0 && ` (${formatNumber(selectedValues.length)})`}
      </BaseDropdown.Toggle>
      <BaseDropdown.Menu
        id={`${id}-options`}
        ref={menuRef}
        hidden={!show}
        className="pgn__dropdown-multiselect px-3"
        role="group"
        aria-labelledby={id}
      >
        {(isSearchable || onSearchChange) && (
          <Form.Control
            type="search"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={query}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
              setQuery(event.target.value);
              onSearchChange?.(event.target.value);
            }}
          />
        )}
        <div role="status" className="small my-2">
          {visible.length ? formatMessage(messages.count, {
            visible: visible.length, total: totalCount ?? options.length,
          }) : formatMessage(messages.empty)}
          {onSearchChange && totalCount !== undefined && totalCount > visible.length && (
            <div>{formatMessage(messages.more)}</div>
          )}
        </div>
        {Array.from(groups, ([group, items]) => (
          <Form.CheckboxSet
            key={group}
            name={id}
            value={selectedValues}
            className="mb-2"
            aria-label={group || label}
          >
            {group && (
              <div className="d-flex align-items-center font-weight-bold">
                {items[0].groupIcon && <Icon src={items[0].groupIcon} className="mr-2" />}
                {group}
              </div>
            )}
            {items.map(option => (
              <Form.Checkbox
                key={option.value}
                value={option.value}
                description={option.description}
                disabled={disableUnselected && !selected.has(option.value)}
                onChange={() => toggle(option)}
              >
                {option.label}
              </Form.Checkbox>
            ))}
          </Form.CheckboxSet>
        ))}
      </BaseDropdown.Menu>
    </BaseDropdown>
  );
}

export default DropdownMultiSelect;
