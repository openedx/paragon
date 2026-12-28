import React, { useState } from 'react';
import { IntlProvider } from 'react-intl';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dropdown from '.';

const options = [
  { value: 'lake', label: 'Lake', group: 'North' },
  {
    value: 'hill', label: 'Hill', group: 'South', description: 'Main campus',
  },
  { value: 'river', label: 'River', group: 'North' },
];

function setup(props = {}, messages = {}) {
  const user = userEvent.setup();
  const onChange = jest.fn();
  function Example() {
    const [values, setValues] = useState([]);
    return (
      <IntlProvider locale="en" messages={messages}>
        <Dropdown.MultiSelect
          label="Schools"
          id="schools"
          options={options}
          selectedValues={values}
          onChange={(next, option) => {
            setValues(next);
            onChange(next, option);
          }}
          {...props}
        />
        <button type="button">Next</button>
      </IntlProvider>
    );
  }
  render(<Example />);
  const toggle = screen.getByRole('button', { name: /^Schools/ });
  return { user, toggle, onChange };
}

describe('Dropdown.MultiSelect', () => {
  it('keeps the menu open across selections and reports the changed option', async () => {
    const { user, toggle, onChange } = setup();
    await user.click(toggle);
    const north = screen.getByRole('group', { name: 'North' });
    expect(within(north).getAllByRole('checkbox')).toHaveLength(2);
    const lake = within(north).getByRole('checkbox', { name: 'Lake' });
    const hill = screen.getByRole('checkbox', { name: 'Hill' });
    expect(hill).toHaveAccessibleDescription('Main campus');
    await user.click(lake);
    await user.click(hill);
    expect(onChange).toHaveBeenLastCalledWith(['lake', 'hill'], options[1]);
    expect(toggle).toHaveAccessibleName('Schools (2)');
    expect(toggle).toHaveClass('btn-primary');
    await user.click(screen.getByText('Lake'));
    expect(onChange).toHaveBeenLastCalledWith(['hill'], options[0]);
    expect(lake).not.toBeChecked();
    expect(hill).toBeChecked();
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(document.body);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('retains hidden selections when searching labels and descriptions locally', async () => {
    const { user, toggle, onChange } = setup({ isSearchable: true });
    await user.click(toggle);
    const search = screen.getByRole('searchbox', { name: 'Search Schools' });
    await user.click(screen.getByRole('checkbox', { name: 'Lake' }));
    await user.type(search, 'CAMPUS');
    expect(screen.queryByRole('group', { name: 'North' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 3');
    await user.click(screen.getByRole('checkbox', { name: 'Hill' }));
    expect(onChange).toHaveBeenLastCalledWith(['lake', 'hill'], options[1]);
    await user.type(search, 'xx');
    expect(screen.getByRole('status')).toHaveTextContent('No results');
    await user.clear(search);
    await user.type(search, 'lake');
    expect(screen.getByRole('checkbox', { name: 'Lake' })).toBeChecked();
  });

  it('leaves remote results to the caller and localizes the search prompt and hint', async () => {
    const onSearchChange = jest.fn();
    const { user, toggle } = setup({ onSearchChange, totalCount: 12 }, {
      'pgn.Dropdown.MultiSelect.search': 'Find {label}',
      'pgn.Dropdown.MultiSelect.more': 'Keep typing',
    });
    await user.click(toggle);
    await user.type(screen.getByRole('searchbox', { name: 'Find Schools' }), 'xyz');
    expect(onSearchChange).toHaveBeenLastCalledWith('xyz');
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Showing 3 of 12');
    expect(screen.getByRole('status')).toHaveTextContent('Keep typing');
  });

  it('allows removals at the selection limit and respects the controlled values', async () => {
    const { user, toggle, onChange } = setup({
      selectedValues: ['river'], disableUnselected: true, hideCaret: true,
    });
    expect(toggle).not.toHaveClass('dropdown-toggle');
    await user.click(toggle);
    expect(screen.getByRole('checkbox', { name: 'Hill' })).toBeDisabled();
    const river = screen.getByRole('checkbox', { name: 'River' });
    await user.click(river);
    expect(onChange).toHaveBeenCalledWith([], options[2]);
    expect(river).toBeChecked();
  });

  it('skips disabled checkboxes when opening from the keyboard', async () => {
    const { user, toggle } = setup({ selectedValues: ['river'], disableUnselected: true });
    await user.tab();
    await user.keyboard(' ');
    expect(screen.getByRole('checkbox', { name: 'River' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(toggle).toHaveFocus();
  });

  it('supports keyboard search, native checkbox selection, Escape and Tab out', async () => {
    const { user, toggle } = setup({ isSearchable: true, options: [{ value: 'a', label: 'School A' }] });
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('searchbox')).toHaveFocus();
    await user.tab();
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).toHaveFocus();
    await user.keyboard(' ');
    expect(checkbox).toBeChecked();
    await user.keyboard('{Escape}');
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.keyboard('{ArrowDown}');
    await user.tab();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
});
