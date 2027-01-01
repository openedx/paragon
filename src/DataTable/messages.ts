import { defineMessages } from 'react-intl';

const messages = defineMessages({
  paginationLabel: {
    id: 'pgn.DataTable.paginationLabel',
    defaultMessage: 'table pagination',
    description: 'Accessibile name for the navigation element of a pagination component',
  },
  filtersDropdownTitle: {
    id: 'pgn.DataTable.filtersDropdownTitle',
    defaultMessage: 'Filters',
    description: 'Title of the filters dropdown',
  },
  selectRow: {
    id: 'pgn.DataTable.selectRow',
    defaultMessage: 'Select row {rowId}',
    description: 'Accessible label for a table row selection checkbox',
  },
  selectAllRowsOnPage: {
    id: 'pgn.DataTable.selectAllRowsOnPage',
    defaultMessage: 'Select all rows on this page',
    description: 'Accessible label for the table header checkbox that selects all rows on the current page',
  },
});

export default messages;
