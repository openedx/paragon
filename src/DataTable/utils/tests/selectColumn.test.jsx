import React from 'react';
import {
  act, waitFor, render, fireEvent, screen,
} from '@testing-library/react';
import { IntlProvider } from 'react-intl';

import '@testing-library/jest-dom';
import { selectColumn } from '../getVisibleColumns';
import DataTableContext from '../../DataTableContext';

const mockDataTableContextValue = {
  isSelectable: true,
  maxSelectedRows: 1,
  onMaxSelectedRows: jest.fn(),
  state: { selectedRowIds: { 0: true } },
  rows: [
    {
      id: '1',
      index: 0,
      name: 'Name 1',
      isSelected: true,
      getToggleRowSelectedProps: () => ({ indeterminate: false, title: 'Toggle Row Selected' }),
    },
    {
      id: '2',
      name: 'Name 2',
      isSelected: false,
      index: 1,
      getToggleRowSelectedProps: () => ({
        indeterminate: false,
        title: 'Toggle Row Selected',
        checked: true,
        onChange: () => {},
      }),
    },
  ],
  getTableProps: () => {},
  prepareRow: (row) => row,
  visibleColumns: [{
    Header: 'Name',
    accessor: 'name',
  }],
};

// eslint-disable-next-line react/prop-types
function RenderCellWithTestWrapper({ children, contextValue }) {
  return (
    <IntlProvider locale="en" messages={{}}>
      <DataTableContext.Provider value={contextValue}>
        {children}
      </DataTableContext.Provider>
    </IntlProvider>
  );
}

describe('selectColumn', () => {
  const { Header, Cell } = selectColumn;

  describe('Header', () => {
    const toggleRowsSelectedProps = {
      indeterminate: false,
      title: 'Toggle All Rows Selected',
      checked: false,
      onChange: jest.fn(),
    };

    const renderWithTestWrapper = (contextValue) => render(
      <IntlProvider locale="en" messages={{}}>
        <DataTableContext.Provider value={contextValue}>
          <Header
            getToggleAllPageRowsSelectedProps={() => toggleRowsSelectedProps}
            getToggleAllRowsSelectedProps={() => toggleRowsSelectedProps}
          />
        </DataTableContext.Provider>
      </IntlProvider>,
    );

    it('should render the CheckboxControl when isSelectable is true and maxSelectedRows is not reached', () => {
      const contextValue = {};

      const { queryByTestId } = renderWithTestWrapper(contextValue);

      const checkbox = queryByTestId('datatable-select-column-checkbox-header');

      expect(checkbox).toBeInTheDocument();
    });

    it('should render CheckboxControl with translated aria-label and preserve title', () => {
      renderWithTestWrapper({});

      const checkbox = screen.getByRole('checkbox', { name: 'Select all rows on this page' });
      expect(checkbox).toHaveAttribute('aria-label', 'Select all rows on this page');
      expect(checkbox).toHaveAttribute('title', 'Toggle All Rows Selected');
      expect(checkbox).toHaveAttribute('data-testid', 'datatable-select-column-checkbox-header');
    });

    it('should render CheckboxControl when maxSelectedRows has a value and isSelectable is not provided', () => {
      const contextValue = {
        maxSelectedRows: 5,
      };

      const { queryByTestId } = renderWithTestWrapper(contextValue);
      const checkbox = queryByTestId('datatable-select-column-checkbox-header');
      expect(checkbox).toBeInTheDocument();
    });

    it('should render null when isSelectable is and maxSelectedRows are provided', () => {
      const contextValue = {
        isSelectable: true,
        maxSelectedRows: 5,
      };

      const { queryByTestId } = renderWithTestWrapper(contextValue);
      const checkbox = queryByTestId('datatable-select-column-checkbox-header');

      expect(checkbox).toBeNull();
    });

    it('should render the CheckboxControl when isSelectable is true and maxSelectedRows is not reached', () => {
      const contextValue = {
        isSelectable: true,
        visibleColumns: [
          selectColumn,
          {
            Header: 'Name',
            accessor: 'name',
          },
        ],

      };

      const { queryByTestId } = renderWithTestWrapper(contextValue);
      const checkbox = queryByTestId('datatable-select-column-checkbox-header');

      expect(checkbox).toBeInTheDocument();
    });
  });

  describe('Cell', () => {
    it('Should disable the cell if  when isSelectable is true and maxSelectedRows has passed the limit', () => {
      const [, row2] = mockDataTableContextValue.rows;

      const { queryByTestId } = render(
        <RenderCellWithTestWrapper contextValue={mockDataTableContextValue}>
          <Cell row={row2} />
        </RenderCellWithTestWrapper>,
      );

      const checkbox = queryByTestId('datatable-select-column-checkbox-cell');
      expect(checkbox).toBeDisabled();
      expect(checkbox).toHaveAttribute('aria-label', 'Select row 2');
      expect(checkbox).toHaveAttribute('title', 'Toggle Row Selected');
    });
    it('Should not disable the cell when the cell is checked, isSelectable is true and maxSelectedRows has passed the limit', () => {
      const [row1] = mockDataTableContextValue.rows;

      const { queryByTestId } = render(
        <RenderCellWithTestWrapper contextValue={mockDataTableContextValue}>
          <Cell row={row1} />
        </RenderCellWithTestWrapper>,
      );

      const checkbox = queryByTestId('datatable-select-column-checkbox-cell');
      expect(checkbox).not.toBeDisabled();
      expect(checkbox).toHaveAttribute('aria-label', 'Select row 1');
      expect(checkbox).toHaveAttribute('title', 'Toggle Row Selected');
    });

    it('Should call onMaxSelectedRows callback when isSelectable is true and maxSelectedRows has passed the limit', async () => {
      const datatableContext = {
        ...mockDataTableContextValue,
        state: { selectedRowIds: { 0: true }, selectedRowsOrdered: [0] },
      };

      const [row1] = mockDataTableContextValue.rows;

      const { queryByTestId } = render(
        <RenderCellWithTestWrapper contextValue={datatableContext}>
          <Cell row={row1} />
        </RenderCellWithTestWrapper>,
      );

      const checkbox = queryByTestId('datatable-select-column-checkbox-cell');

      // Fire the click event inside an act
      await act(async () => {
        fireEvent.click(checkbox);
      });

      // Wait for the useEffect to complete
      await waitFor(() => {
        expect(datatableContext.onMaxSelectedRows).toHaveBeenCalled();
      });
    });
  });
});
