---
title: 'Dropdown'
type: 'component'
components:
- Dropdown
- DropdownItem
- DropdownMenu
- DropdownMultiSelect
- DropdownButton
- DropdownToggle
- DropdownHeader
- DropdownDivider
categories:
- Navigation
status: 'Stable'
designStatus: 'Done'
devStatus: 'Done'
---

<p className="lead">
  This is a pass through component from React-Bootstrap.<br/>
  <a href="https://react-bootstrap-v4.netlify.app/components/dropdowns/" target="_blank" rel="noopener noreferrer">
    See React-Bootstrap for documentation.
  </a>
</p>

## Basic Usage
```jsx live
<DropdownButton id="dropdown-basic-button" title="Dropdown button">
  <Dropdown.Item href="#/action-1">Action</Dropdown.Item>
  <Dropdown.Item href="#/action-2">Another action</Dropdown.Item>
  <Dropdown.Item href="#/action-3">Something else</Dropdown.Item>
</DropdownButton>
```

## Advanced Usage

```jsx live
<>
  <Dropdown onToggle={(isOpen, event, metadata) => console.log('debug', 'onToggle', { isOpen, event, metadata })} className="mb-3">
    <Dropdown.Toggle variant="success" id="dropdown-basic-1">
      Dropdown Button
    </Dropdown.Toggle>
    <Dropdown.Menu>
      <Dropdown.Header>Header</Dropdown.Header>
      <Dropdown.Item>Action</Dropdown.Item>
      <Dropdown.Item>Another action</Dropdown.Item>
      <Dropdown.Divider />
      <Dropdown.Item>Something else</Dropdown.Item>
    </Dropdown.Menu>
  </Dropdown>

  <Dropdown variant="dark" onToggle={(isOpen, event, metadata) => console.log('debug', 'onToggle', { isOpen, event, metadata })} className="mb-3">
    <Dropdown.Toggle variant="success" id="dropdown-basic-2">
      Dark Variant
    </Dropdown.Toggle>
    <Dropdown.Menu>
      <Dropdown.Header>Header</Dropdown.Header>
      <Dropdown.Item>Action</Dropdown.Item>
      <Dropdown.Item>Another action</Dropdown.Item>
      <Dropdown.Divider />
      <Dropdown.Item>Something else</Dropdown.Item>
    </Dropdown.Menu>
  </Dropdown>
  <Dropdown autoClose={false} onToggle={(isOpen, event, metadata) => console.log('debug', 'onToggle', { isOpen, event, metadata })} className="mb-3">
    <Dropdown.Toggle variant="success" id="dropdown-basic-2">
      autoClose=false
    </Dropdown.Toggle>
    <Dropdown.Menu>
      <Dropdown.Header>Header</Dropdown.Header>
      <Dropdown.Item>Action</Dropdown.Item>
      <Dropdown.Item>Another action</Dropdown.Item>
      <Dropdown.Divider />
      <Dropdown.Item>Something else</Dropdown.Item>
    </Dropdown.Menu>
  </Dropdown>
  <Dropdown autoClose="inside" onToggle={(isOpen, event, metadata) => console.log('debug', 'onToggle', { isOpen, event, metadata })} className="mb-3">
    <Dropdown.Toggle variant="success" id="dropdown-basic-3">
      autoClose=inside
    </Dropdown.Toggle>
    <Dropdown.Menu>
      <Dropdown.Header>Header</Dropdown.Header>
      <Dropdown.Item>Action</Dropdown.Item>
      <Dropdown.Item>Another action</Dropdown.Item>
      <Dropdown.Divider />
      <Dropdown.Item>Something else</Dropdown.Item>
    </Dropdown.Menu>
  </Dropdown>
  <Dropdown autoClose="outside" onToggle={(isOpen, event, metadata) => console.log('debug', 'onToggle', { isOpen, event, metadata })} className="mb-3">
    <Dropdown.Toggle variant="success" id="dropdown-basic-4">
      autoClose=outside
    </Dropdown.Toggle>
    <Dropdown.Menu>
      <Dropdown.Header>Header</Dropdown.Header>
      <Dropdown.Item>Action</Dropdown.Item>
      <Dropdown.Item>Another action</Dropdown.Item>
      <Dropdown.Divider />
      <Dropdown.Item>Something else</Dropdown.Item>
    </Dropdown.Menu>
  </Dropdown>
</>
```

## With IconButton

You can use `Dropdown.Toggle` with [IconButton](/components/iconbutton) component, note that all props you provide to `Dropdown.Toggle` will get passed down to the `IconButton`.

```jsx live
<Dropdown>
  <Dropdown.Toggle
    id="dropdown-toggle-with-iconbutton"
    as={IconButton}
    src={MoreVert}
    iconAs={Icon}
    variant="primary"
    aria-label="More actions"
  />
  <Dropdown.Menu>
    <Dropdown.Item href="#/action-1">Action</Dropdown.Item>
    <Dropdown.Item href="#/action-2">Another action</Dropdown.Item>
    <Dropdown.Item href="#/action-3">Something else</Dropdown.Item>
  </Dropdown.Menu>
</Dropdown>
```

## Select multiple options

`Dropdown.MultiSelect` combines a toggle and a group of checkboxes. Give each option a unique string `value` and a `label`. Keep the selected values in the parent. The `onChange(values, changedOption)` callback supplies the full selection, including values hidden by a search.

Open the dropdown with Enter, Space or Arrow Down. Use Tab and Shift+Tab to move between controls, Space to check or uncheck a choice, and Escape to return to the toggle.

```jsx live
() => {
  const [selected, setSelected] = useState([]);
  return (
    <Dropdown.MultiSelect
      id="course-status"
      label="Status"
      options={[
        { value: 'draft', label: 'Draft' },
        { value: 'live', label: 'Published' },
        { value: 'archived', label: 'Archived' },
      ]}
      selectedValues={selected}
      onChange={values => setSelected(values)}
    />
  );
}
```

### Search and selection limits

Set `isSearchable` to filter by label or description. At a selection limit, `disableUnselected` leaves checked options available for removal.

```jsx live
() => {
  const [selected, setSelected] = useState(['lake']);
  return (
    <Dropdown.MultiSelect
      id="campus-filter"
      label="Campuses"
      iconBefore={FilterList}
      hideCaret
      isSearchable
      options={[
        { value: 'lake', label: 'Lake', description: 'Main campus' },
        { value: 'hill', label: 'Hill', description: 'North campus' },
        { value: 'river', label: 'River', description: 'West campus' },
      ]}
      selectedValues={selected}
      onChange={values => setSelected(values)}
      disableUnselected={selected.length >= 2}
    />
  );
}
```

### Grouped choices

Give related choices the same `group` label. Each group uses the first visible choice's optional `groupIcon`.

```jsx live
() => {
  const [selected, setSelected] = useState([]);
  return (
    <Dropdown.MultiSelect
      id="organization-type"
      label="Organizations"
      options={[
        { value: 'college', label: 'College', group: 'Education', groupIcon: School },
        { value: 'university', label: 'University', group: 'Education', groupIcon: School },
        { value: 'company', label: 'Company', group: 'Industry', groupIcon: Business },
      ]}
      selectedValues={selected}
      onChange={values => setSelected(values)}
    />
  );
}
```

### Migrating a custom filter

For an Admin Console `MultipleChoiceFilter`, map the choice's display name to `label` and group name to `group`. Pass the filter's values as `selectedValues` and adapt `onChange` to call `setFilter`. For remote results, supply `onSearchChange(query)` to handle searches in the app. It enables the search field and skips local filtering. Update `options` with the latest page and `totalCount` with the total number of matches. Keep selections from other pages in `selectedValues`.
