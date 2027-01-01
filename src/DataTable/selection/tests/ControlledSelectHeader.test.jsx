import React, { useContext } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import ControlledSelectHeader from '../ControlledSelectHeader';
import DataTable from '../..';
import DataTableContext from '../../DataTableContext';
import * as selectActions from '../data/actions';
import { getRowIds } from '../data/helpers';

function DataTableContextChild() {
  const contextValue = useContext(DataTableContext);
  return (
    <div className="context-value" data-contextvalue={contextValue} />
  );
}

// eslint-disable-next-line react/prop-types
function ControlledSelectHeaderWrapper({ tableProps, selectProps, ...rest }) {
  return (
    <IntlProvider locale="en" messages={{}}>
      <DataTable {...tableProps}>
        <ControlledSelectHeader {...selectProps} {...rest} />
        <DataTableContextChild />
      </DataTable>
    </IntlProvider>
  );
}

const mockToggleAllPageRowsSelectedProps = jest.fn();
const rows = [{ id: 1 }, { id: 2 }];
const tableProps = {
  columns: [],
  data: [],
  itemCount: 2,
  getToggleAllPageRowsSelectedProps: mockToggleAllPageRowsSelectedProps,
  state: {
    selectedRowIds: [],
  },
};

describe('<ControlledSelectHeader />', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('correctly selects all page rows', async () => {
    const user = userEvent.setup();
    const isChecked = true;
    mockToggleAllPageRowsSelectedProps.mockReturnValue({
      checked: isChecked,
      indeterminate: false,
    });
    const spy = jest.spyOn(selectActions, 'setSelectedRowsAction');
    const selectProps = { rows };
    render(<ControlledSelectHeaderWrapper tableProps={tableProps} selectProps={selectProps} />);

    const checkbox = screen.getByRole('checkbox');
    await user.click(checkbox);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(rows, tableProps.itemCount);
  });

  it('correctly unselects all page rows', async () => {
    const user = userEvent.setup();
    const spy = jest.spyOn(selectActions, 'clearPageSelectionAction');
    mockToggleAllPageRowsSelectedProps.mockReturnValue({
      checked: false,
      indeterminate: false,
    });
    const selectProps = { rows };
    const selectedRowIds = {};
    rows.forEach((row) => {
      selectedRowIds[row.id] = true;
    });
    const newTableProps = {
      ...tableProps,
      state: { selectedRowIds },
      isAllPageRowsSelected: true,
    };
    render(<ControlledSelectHeaderWrapper tableProps={newTableProps} selectProps={selectProps} />);

    const checkbox = screen.getByRole('checkbox');
    await user.click(checkbox);

    expect(spy).toHaveBeenCalledTimes(1);
    const rowIds = getRowIds(rows).map(id => id.toString());
    expect(spy).toHaveBeenCalledWith(rowIds);
  });

  it('correctly shows indeterminate checkbox when some page rows (not all) are selected', () => {
    const isIndeterminate = true;
    mockToggleAllPageRowsSelectedProps.mockReturnValue({
      indeterminate: isIndeterminate,
      title: 'Toggle All Current Page Rows Selected',
    });
    const selectProps = { rows };
    const newTableProps = {
      ...tableProps,
      state: {
        selectedRowIds: {
          [rows[0].id]: true,
        },
      },
    };
    render(<ControlledSelectHeaderWrapper tableProps={newTableProps} selectProps={selectProps} />);

    const checkbox = screen.getByRole('checkbox', { name: 'Select all rows on this page' });
    expect(checkbox).toHaveAttribute('aria-label', 'Select all rows on this page');
    expect(checkbox).toHaveAttribute('title', 'Toggle All Current Page Rows Selected');
    expect(checkbox.indeterminate).toEqual(isIndeterminate);
  });

  it('renders a translated aria-label even when title is provided', () => {
    mockToggleAllPageRowsSelectedProps.mockReturnValue({
      checked: false,
      indeterminate: false,
      title: 'Toggle All Current Page Rows Selected',
    });
    render(<ControlledSelectHeaderWrapper tableProps={tableProps} selectProps={{ rows }} />);

    const checkbox = screen.getByRole('checkbox', { name: 'Select all rows on this page' });
    expect(checkbox).toHaveAttribute('aria-label', 'Select all rows on this page');
    expect(checkbox).toHaveAttribute('title', 'Toggle All Current Page Rows Selected');
  });
});
