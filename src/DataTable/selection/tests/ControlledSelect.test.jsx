import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import ControlledSelect from '../ControlledSelect';
import DataTable from '../..';
import * as selectActions from '../data/actions';

// eslint-disable-next-line react/prop-types
function ControlledSelectWrapper({ tableProps, selectProps, ...rest }) {
  return (
    <IntlProvider locale="en" messages={{}}>
      <DataTable {...tableProps}>
        <ControlledSelect {...selectProps} {...rest} />
      </DataTable>
    </IntlProvider>
  );
}

const mockGetToggleRowSelectedProps = jest.fn();
const baseRow = {
  id: 1,
  getToggleRowSelectedProps: mockGetToggleRowSelectedProps,
};
const tableProps = {
  columns: [],
  data: [],
  itemCount: 2,
};

describe('<ControlledSelect />', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('correctly selects a row', async () => {
    const isChecked = true;
    mockGetToggleRowSelectedProps.mockReturnValue({ checked: isChecked });
    const spy = jest.spyOn(selectActions, 'addSelectedRowAction');
    const row = { ...baseRow, isSelected: false };
    const selectProps = { row };
    render(<ControlledSelectWrapper tableProps={tableProps} selectProps={selectProps} />);

    const checkbox = screen.getByRole('checkbox');
    await userEvent.click(checkbox);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(row, tableProps.itemCount);
  });

  it('correctly unselects a row', async () => {
    const isChecked = false;
    mockGetToggleRowSelectedProps.mockReturnValue({ checked: isChecked });
    const spy = jest.spyOn(selectActions, 'deleteSelectedRowAction');
    const row = { ...baseRow, isSelected: true };
    const selectProps = { row };
    render(<ControlledSelectWrapper tableProps={tableProps} selectProps={selectProps} />);

    const checkbox = screen.getByRole('checkbox');
    await userEvent.click(checkbox);

    expect(spy).toHaveBeenCalledWith(row.id);
  });

  it('renders a translated aria-label per row even when title is provided', () => {
    mockGetToggleRowSelectedProps.mockReturnValue({
      checked: false,
      title: 'Toggle Row Selected',
    });
    const numericRow = { ...baseRow, id: 1, isSelected: false };
    const stringRow = { ...baseRow, id: '2', isSelected: false };

    const { rerender } = render(
      <ControlledSelectWrapper tableProps={tableProps} selectProps={{ row: numericRow }} />,
    );
    const firstCheckbox = screen.getByRole('checkbox', { name: 'Select row 1' });
    expect(firstCheckbox).toHaveAttribute('aria-label', 'Select row 1');
    expect(firstCheckbox).toHaveAttribute('title', 'Toggle Row Selected');

    rerender(<ControlledSelectWrapper tableProps={tableProps} selectProps={{ row: stringRow }} />);
    const secondCheckbox = screen.getByRole('checkbox', { name: 'Select row 2' });
    expect(secondCheckbox).toHaveAttribute('aria-label', 'Select row 2');
    expect(secondCheckbox).toHaveAttribute('title', 'Toggle Row Selected');
  });
});
